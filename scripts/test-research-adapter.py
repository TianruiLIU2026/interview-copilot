"""离线契约测试：调用真实 upstream 函数，以假 HTTP 响应验证 Adapter 边界。"""
import importlib.util
import json
import os
from pathlib import Path
import sys
import time
import unittest
from unittest.mock import patch
import requests

ROOT = Path(__file__).resolve().parent.parent
SPIDER = Path(os.environ.get("INTERVIEW_SPIDER_DIR", str(ROOT.parent.parent / "interview-experience-spider")))
sys.path.insert(0, str(SPIDER))
spec = importlib.util.spec_from_file_location("adapter", ROOT / "scripts" / "research-adapter.py")
adapter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(adapter)
import scrape_nowcoder as nc
import scrape_xhs as xhs


def response(body, status=200):
    result = requests.Response()
    result.status_code = status
    result._content = (body if isinstance(body, str) else json.dumps(body, ensure_ascii=False)).encode("utf-8")
    result._content_consumed = True
    result.encoding = "utf-8"
    return result


class FakeClient:
    exceptions = requests.exceptions
    def __init__(self, handler):
        self.handler, self.calls = handler, []

    def request(self, method, url, **kwargs):
        self.calls.append((method, url, kwargs))
        return self.handler(method, url, kwargs)


def xhs_fixture(items, details):
    def handler(method, url, kwargs):
        if url.endswith("search/notes"):
            return response({"success": True, "data": {"items": items}})
        note_id = json.loads(kwargs["data"])["source_note_id"]
        detail = details[note_id]
        if isinstance(detail, Exception):
            raise detail
        if "success" in detail:
            return response(detail)
        return response({"success": True, "data": {"items": [{"note_card": {"note_id": note_id, **detail}}]}})
    return handler


def candidate(note_id, kind="normal"):
    return {"id": note_id, "note_card": {"type": kind, "display_title": "测试面经"}, "xsec_token": "fixture-private-token"}


class AdapterTests(unittest.TestCase):
    def run_xhs(self, items, details):
        client = FakeClient(xhs_fixture(items, details))
        transport = adapter.CheckedRequests("xiaohongshu", time.monotonic() + 30, client)
        with patch.object(xhs, "build_headers", return_value={}), patch.object(xhs, "requests", xhs.requests):
            result = adapter.Adapter("xiaohongshu", "公司 岗位 面经", xhs, transport, {}, delay=0).run()
        return result, client

    def test_fifteen_reads_dedup_and_metadata(self):
        items = [candidate("a"), candidate("a")] + [candidate(str(i)) for i in range(20)]
        details = {item["id"]: {"type": "normal", "title": "面经", "desc": "真实文字正文", "time": 1700000000000,
                               "user": {"nickname": "测试作者"}, "image_list": [{}]} for item in items}
        result, client = self.run_xhs(items, details)
        self.assertEqual(len(result["posts"]), 15)
        self.assertEqual(result["execution"]["attempted_count"], 15)
        self.assertEqual(len([call for call in client.calls if call[1].endswith("/feed")]), 15)
        post = result["posts"][0]
        self.assertEqual(post["content_type"], "image_text")
        self.assertEqual(post["author"], "测试作者")
        self.assertEqual(post["published_at"], "2023-11-14T22:13:20Z")
        self.assertNotIn("fixture-private-token", json.dumps(result))
        self.assertNotIn("xsec_token", post["url"])

    def test_video_image_only_and_unknown_type_are_excluded(self):
        items = [candidate("v", "video"), candidate("i"), candidate("t"), candidate("unknown")]
        details = {"i": {"type": "normal", "desc": "  ", "image_list": [{}]},
                   "t": {"type": "normal", "desc": "文字正文"}, "unknown": {"desc": "不能确认帖子类型"}}
        result, _ = self.run_xhs(items, details)
        self.assertEqual([p["source_post_id"] for p in result["posts"]], ["t"])
        self.assertEqual(result["execution"]["attempted_count"], 3)
        self.assertEqual(result["execution"]["skipped_count"], 3)

    def test_unreadable_candidates_do_not_consume_retained_body_budget(self):
        items = [candidate(str(i)) for i in range(25)]
        details = {str(i): {"type": "normal", "desc": "" if i < 5 else "可读取正文"} for i in range(25)}
        result, _ = self.run_xhs(items, details)
        self.assertEqual(len(result["posts"]), 15)
        self.assertEqual(result["execution"]["attempted_count"], 20)
        self.assertEqual(result["execution"]["skipped_count"], 5)

    def test_cookie_expired_preserves_first_body_and_stops(self):
        result, client = self.run_xhs([candidate("a"), candidate("b"), candidate("c")], {
            "a": {"type": "normal", "desc": "已获取正文"},
            "b": {"success": False, "msg": "登录已过期"},
        })
        self.assertEqual(result["execution"]["status"], "partial")
        self.assertEqual(result["execution"]["reasons"][0]["code"], "cookie_invalid")
        self.assertEqual(len(result["posts"]), 1)
        self.assertEqual(len([call for call in client.calls if call[1].endswith("/feed")]), 2)

    def test_timeout_is_not_empty_success(self):
        result, _ = self.run_xhs([candidate("a")], {"a": requests.exceptions.Timeout("fixture-private-token")})
        self.assertEqual(result["execution"]["status"], "failed")
        self.assertEqual(result["execution"]["reasons"][0]["code"], "timeout")
        self.assertNotIn("fixture-private-token", json.dumps(result))

    def test_local_crawler_errors_are_not_replaced_by_preflight(self):
        cases = [(response({"success": False}, 429), "rate_limited"),
                 (response({"success": False}, 461), "captcha"),
                 (response({"success": False}, 401), "cookie_invalid"),
                 (response("not json"), "parse_error")]
        for upstream_response, expected in cases:
            with self.subTest(expected=expected):
                client = FakeClient(lambda *_: upstream_response)
                transport = adapter.CheckedRequests("nowcoder", time.monotonic() + 30, client)
                with patch.object(nc, "requests", nc.requests):
                    result = adapter.Adapter("nowcoder", "公司 岗位 面经", nc, transport, delay=0).run()
                self.assertEqual(result["execution"]["reasons"][0]["code"], expected)
                self.assertEqual(len(client.calls), 1)
                self.assertEqual(client.calls[0][0], "POST")
                self.assertEqual(client.calls[0][1], nc.SEARCH_API)
                self.assertEqual(result["posts"], [])

    def test_nowcoder_feed_nested_body_and_discuss(self):
        def handler(method, url, kwargs):
            if url.endswith("/search"):
                return response({"success": True, "data": {"totalPage": 1, "records": [
                    {"rc_type": 201, "data": {"momentData": {"uuid": "feed1", "title": "Feed"}}},
                    {"rc_type": 207, "data": {"contentData": {"id": "2", "title": "Discuss"}}},
                ]}})
            if "/feed/main/" in url:
                return response('<div class="feed-content-text">开头<div>嵌套正文</div>结尾<img src="no-fetch"><script>恶意脚本</script></div><div>评论不得进入</div>')
            return response({"success": True, "data": {"title": "Discuss", "richText": "<p>第一段</p><p>第二段</p>",
                            "createTime": 1700000000000, "userInfo": {"nickname": "作者"}}})
        client = FakeClient(handler)
        with patch.object(nc, "requests", nc.requests):
            result = adapter.Adapter("nowcoder", "公司 岗位 面经", nc,
                                     adapter.CheckedRequests("nowcoder", time.monotonic() + 30, client), delay=0).run()
        self.assertEqual(len(result["posts"]), 2)
        feed, discuss = result["posts"]
        self.assertIn("结尾", feed["content_text"])
        self.assertNotIn("评论", feed["content_text"])
        self.assertNotIn("脚本", feed["content_text"])
        self.assertEqual(feed["source_post_type"], "feed")
        self.assertEqual(discuss["source_post_type"], "discuss")
        self.assertEqual(discuss["author"], "作者")
        self.assertIsNone(feed["published_at"])

    def test_cookie_missing_and_malformed_config(self):
        with patch.object(Path, "is_file", return_value=False):
            with self.assertRaises(adapter.RetrievalFailure) as error:
                adapter.load_cookies(SPIDER)
            self.assertEqual(error.exception.code, "cookie_missing")
        with patch.object(Path, "is_file", return_value=True), patch.object(Path, "read_text", return_value="not-json"):
            with self.assertRaises(adapter.RetrievalFailure) as error:
                adapter.load_cookies(SPIDER)
            self.assertEqual(error.exception.code, "config_invalid")

    def test_verification_not_misreported_as_expired_cookie(self):
        self.assertEqual(adapter.classify_failure(461), "captcha")
        self.assertEqual(adapter.classify_failure(200, {"code": 461}), "captcha")
        self.assertEqual(adapter.classify_failure(429), "rate_limited")
        self.assertEqual(adapter.classify_failure(403), "access_denied")
        self.assertEqual(adapter.classify_failure(200, {"msg": "请登录后操作"}), "cookie_invalid")

    def test_wrong_note_identity_rejected(self):
        result, _ = self.run_xhs([candidate("a")], {"a": {"note_id": "wrong", "type": "normal", "desc": "正文"}})
        self.assertEqual(result["posts"], [])
        self.assertEqual(result["execution"]["reasons"][0]["code"], "parse_error")

    def test_unknown_date_remains_null(self):
        self.assertIsNone(adapter.published_at("昨天"))
        self.assertIsNone(adapter.published_at("2026-09-17T12:30:00"))
        self.assertIsNone(adapter.published_at(0))


if __name__ == "__main__":
    unittest.main()
