"""请求内 Adapter：调用现有爬虫，不落盘、不修改 upstream，不输出凭据。"""
import contextlib
from datetime import datetime, timezone
from html import unescape
from html.parser import HTMLParser
import importlib
import io
import json
import os
from pathlib import Path
import re
import sys
import time
from urllib.parse import urlsplit

# 正式覆盖验证：每个平台最多保留 15 篇可定位文字正文；不是产品长期配额。
MAX_BODY_READS = 15
MAX_DETAIL_ATTEMPTS = 45
MAX_CANDIDATE_PAGES = 3
MAX_RESPONSE_BYTES = 2_000_000
RESTRICTED = {"cookie_missing", "cookie_invalid", "captcha",
              "access_denied", "rate_limited"}
MESSAGES = {
    "cookie_missing": "小红书 Cookie 未配置，请在服务端本地配置有效登录状态。",
    "cookie_invalid": "来源登录状态不可用，请在平台正常登录后更新本地 Cookie。",
    "captcha": "平台要求安全验证，本次采集已停止，请在平台自行处理。",
    "access_denied": "平台拒绝访问，本次采集已停止。",
    "rate_limited": "平台限制访问频率，请稍后再试。",
    "timeout": "本平台检索超时，已保留此前获取的正文。",
    "network_error": "无法连接来源平台，请稍后再试。",
    "upstream_error": "来源平台返回异常，请稍后再试。",
    "parse_error": "来源响应格式不符合预期，未将其作为正文返回。",
    "post_unavailable": "部分帖子已删除或无法读取。",
    "dependency_missing": "爬虫或 Python/Node 签名依赖不可用，请检查服务端配置。",
    "config_invalid": "本地爬虫配置格式不正确，请检查配置文件。",
    "response_too_large": "来源响应超过本轮读取上限，已跳过。",
    "adapter_error": "采集适配器执行失败，请检查本地爬虫版本及运行依赖。",
}


class RetrievalFailure(Exception):
    def __init__(self, code):
        self.code = code
        super().__init__(MESSAGES[code])


def utc_now():
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def published_at(value):
    # 不把未知时区的时间或检索时间猜成发布时间。
    try:
        if isinstance(value, bool) or value is None:
            return None
        if isinstance(value, (float, int)) or (isinstance(value, str) and value.isdigit()):
            number = float(value)
            if number > 100_000_000_000:
                number /= 1000
            if number < 946684800 or number > time.time() + 86400:
                return None
            result = datetime.fromtimestamp(number, timezone.utc)
        elif isinstance(value, str):
            result = datetime.fromisoformat(value.replace("Z", "+00:00"))
            if result.tzinfo is None:
                return None
        else:
            return None
        return result.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    except (ValueError, OverflowError, OSError):
        return None


def author_name(data):
    for key in ("user", "userInfo", "userBrief", "author"):
        user = data.get(key)
        if isinstance(user, dict):
            for field in ("nickname", "nickName", "name"):
                if isinstance(user.get(field), str) and user[field].strip():
                    return user[field].strip()
    return None


def classify_failure(status, data=None):
    data = data if isinstance(data, dict) else {}
    message = str(data.get("msg") or data.get("message") or "").lower()
    if status == 429 or any(x in message for x in ("频繁", "限流", "rate limit")):
        return "rate_limited"
    if status in (461, 471) or data.get("code") in (461, 471) or any(x in message for x in ("验证码", "安全验证", "captcha", "verify")):
        return "captcha"
    if status == 401 or any(x in message for x in ("登录", "login", "session expired")):
        return "cookie_invalid"
    if status == 403:
        return "access_denied"
    if status in (404, 410):
        return "post_unavailable"
    return "upstream_error"


class CheckedRequests:
    """只替换当前子进程中 crawler.requests 的引用；保留响应和被 upstream 吞掉的异常。"""
    def __init__(self, source, deadline, client=None):
        self.client = client or importlib.import_module("requests")
        self.source = source
        self.deadline = deadline
        self.reset()

    def reset(self):
        self.data = None
        self.text = ""
        self.failure = None

    def _read(self, method, url, **kwargs):
        remaining = self.deadline - time.monotonic()
        if remaining <= 0:
            raise RetrievalFailure("timeout")
        kwargs.update(timeout=min(12, remaining), allow_redirects=False, stream=True)
        try:
            response = self.client.request(method, url, **kwargs)
            chunks, size = [], 0
            try:
                for chunk in response.iter_content(65536):
                    if time.monotonic() >= self.deadline:
                        raise RetrievalFailure("timeout")
                    size += len(chunk)
                    if size > MAX_RESPONSE_BYTES:
                        raise RetrievalFailure("response_too_large")
                    chunks.append(chunk)
                response._content = b"".join(chunks)
                response.encoding = "utf-8"
            finally:
                response.close()
            return response
        except self.client.exceptions.Timeout:
            raise RetrievalFailure("timeout") from None
        except self.client.exceptions.RequestException:
            raise RetrievalFailure("network_error") from None

    def request(self, method, url, **kwargs):
        try:
            parts = urlsplit(url)
            hosts = {"nowcoder": {"gw-c.nowcoder.com", "www.nowcoder.com"},
                     "xiaohongshu": {"edith.xiaohongshu.com"}}
            if parts.scheme != "https" or parts.hostname not in hosts[self.source] or parts.port not in (None, 443):
                raise RetrievalFailure("access_denied")
            response = self._read(method, url, **kwargs)
            if 300 <= response.status_code < 400:
                raise RetrievalFailure("access_denied")
            is_json = "/api/" in parts.path
            if is_json:
                try:
                    self.data = response.json()
                except ValueError:
                    raise RetrievalFailure(classify_failure(response.status_code) if response.status_code >= 400 else "parse_error") from None
            else:
                self.text = response.text
            if response.status_code >= 400:
                raise RetrievalFailure(classify_failure(response.status_code, self.data))
            if is_json:
                if not isinstance(self.data, dict) or not isinstance(self.data.get("success"), bool):
                    raise RetrievalFailure("parse_error")
                if not self.data["success"]:
                    raise RetrievalFailure(classify_failure(response.status_code, self.data))
            return response
        except RetrievalFailure as error:
            self.failure = error
            raise

    def get(self, url, **kwargs):
        return self.request("GET", url, **kwargs)

    def post(self, url, **kwargs):
        return self.request("POST", url, **kwargs)


class FeedBody(HTMLParser):
    """只读取帖子正文容器，嵌套 div 不截断；不读取评论、图片或脚本。"""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.depth = 0
        self.ignored = 0
        self.parts = []
        self.has_images = False
        self.has_video = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if not self.depth:
            if "feed-content-text" not in attrs.get("class", "").split():
                return
            self.depth = 1
            return
        if tag not in {"br", "img", "hr", "input", "meta", "link", "source", "wbr"}:
            self.depth += 1
        if tag in {"script", "style"}:
            self.ignored += 1
        self.has_images |= tag == "img"
        self.has_video |= tag == "video"
        if tag in {"br", "p", "div", "li"}:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if self.depth:
            if tag in {"script", "style"} and self.ignored:
                self.ignored -= 1
            if tag not in {"br", "img", "hr", "input", "meta", "link", "source", "wbr"}:
                self.depth -= 1
            if tag in {"p", "div", "li"}:
                self.parts.append("\n")

    def handle_data(self, data):
        if self.depth and not self.ignored:
            self.parts.append(data)


def feed_metadata(html, post_id):
    for match in re.finditer(r'"momentData"\s*:\s*', html):
        try:
            data, _ = json.JSONDecoder().raw_decode(html[match.end():])
            if isinstance(data, dict) and str(data.get("uuid")) == post_id:
                return data
        except ValueError:
            continue
    return {}


def load_cookies(spider_dir):
    try:
        path = Path(os.environ.get("INTERVIEW_SPIDER_CONFIG", str(spider_dir / "config.json")))
        if not path.is_file():
            raise RetrievalFailure("cookie_missing")
        config = json.loads(path.read_text(encoding="utf-8-sig"))
        cookies = config.get("xiaohongshu", {}).get("cookies", {})
        if not isinstance(cookies, dict):
            raise RetrievalFailure("config_invalid")
        for name in ("a1", "web_session"):
            value = cookies.get(name)
            if not isinstance(value, str) or not value.strip() or any(x in value for x in ("填入", "你的", "your_")):
                raise RetrievalFailure("cookie_missing")
        return {key: value for key, value in cookies.items() if key in {"a1", "web_session", "webId", "gid"} and isinstance(value, str)}
    except (OSError, ValueError, AttributeError):
        raise RetrievalFailure("config_invalid") from None


class Adapter:
    def __init__(self, source, query, crawler, transport, cookies=None, emit=None, delay=0.8):
        self.source, self.query = source, query
        self.crawler, self.transport = crawler, transport
        self.cookies, self.emit, self.delay = cookies, emit, delay
        self.posts = []
        self.execution = {"source": source, "status": "success", "reasons": [],
                          "discovered_count": 0, "attempted_count": 0,
                          "returned_count": 0, "skipped_count": 0}
        # 模块级引用隔离在每个平台独立子进程；不 monkeypatch 全局 requests。
        crawler.requests = transport

    def snapshot(self):
        self.execution["returned_count"] = len(self.posts)
        result = {"posts": self.posts, "execution": self.execution}
        if self.emit:
            self.emit(result)
        return result

    def fail(self, error):
        if not any(x["code"] == error.code for x in self.execution["reasons"]):
            self.execution["reasons"].append({"code": error.code, "message": MESSAGES[error.code]})
        self.execution["status"] = "partial" if self.posts else ("restricted" if error.code in RESTRICTED else "failed")

    def call(self, function, *args, **kwargs):
        self.transport.reset()
        # upstream 异常可能包含请求头；不向协议 stdout 或日志转发其 print。
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            result = function(*args, **kwargs)
        if self.transport.failure:
            raise self.transport.failure
        return result

    def candidates(self):
        if self.source == "nowcoder":
            records = self.call(self.crawler.search, self.query, max_pages=MAX_CANDIDATE_PAGES, delay=self.delay)
            raw = (self.transport.data or {}).get("data")
            if not isinstance(raw, dict) or not isinstance(raw.get("records"), list):
                raise RetrievalFailure("parse_error")
            return records
        candidates = []
        for page in range(1, MAX_CANDIDATE_PAGES + 1):
            result = self.call(self.crawler.search_notes, self.query, page=page, page_size=20, cookies=self.cookies)
            data = result.get("data") if isinstance(result, dict) else None
            if not isinstance(data, dict) or not isinstance(data.get("items"), list):
                raise RetrievalFailure("parse_error")
            candidates.extend(item for item in data["items"] if isinstance(item, dict) and isinstance(item.get("note_card"), dict))
            if not data["items"]:
                break
            if page < MAX_CANDIDATE_PAGES:
                time.sleep(self.delay)
        return candidates

    def detail(self, candidate, post_id, post_type):
        if self.source == "xiaohongshu":
            self.call(self.crawler.fetch_note, post_id, candidate.get("xsec_token", ""), self.cookies)
            items = (self.transport.data or {}).get("data", {}).get("items", [])
            if not items:
                raise RetrievalFailure("post_unavailable")
            note = items[0].get("note_card", {})
            if not isinstance(note, dict) or str(note.get("note_id", "")) != post_id:
                raise RetrievalFailure("parse_error")
            if note.get("type") != "normal":
                return None
            content = note.get("desc")
            if not isinstance(content, str) or not content.strip():
                return None
            metadata = note
            title = note.get("title") or candidate["note_card"].get("display_title") or "无标题"
            kind = "image_text" if note.get("image_list") else "text"
            url = f"https://www.xiaohongshu.com/explore/{post_id}"
        else:
            if post_type == "feed":
                detail = self.call(self.crawler.fetch_feed, post_id)
                parser = FeedBody()
                parser.feed(self.transport.text)
                metadata = feed_metadata(self.transport.text, post_id)
                if parser.has_video or metadata.get("video") or metadata.get("videoUrl"):
                    return None
                content = "".join(parser.parts).strip()
                if not content and isinstance(metadata.get("content"), str):
                    content = self.crawler.html_to_text(metadata["content"])
                kind = "image_text" if parser.has_images else "text"
                title = metadata.get("title") or candidate.get("title") or (detail or {}).get("title")
                url = f"https://www.nowcoder.com/feed/main/detail/{post_id}"
            else:
                detail = self.call(self.crawler.fetch_discuss, post_id)
                metadata = (self.transport.data or {}).get("data")
                if not isinstance(metadata, dict):
                    raise RetrievalFailure("parse_error")
                raw = metadata.get("richText") or metadata.get("content") or ""
                if not isinstance(raw, str):
                    raise RetrievalFailure("parse_error")
                if metadata.get("video") or metadata.get("videoUrl") or re.search(r"<video\b", raw, re.I):
                    return None
                content = (detail or {}).get("content", "")
                kind = "image_text" if re.search(r"<img\b", raw, re.I) else "text"
                title = (detail or {}).get("title") or candidate.get("title")
                url = f"https://www.nowcoder.com/discuss/{post_id}"
            if not content.strip():
                return None
        post = {"source": self.source, "source_post_id": post_id, "url": url,
                "title": unescape(str(title or "无标题")), "content_text": content.strip(),
                "author": author_name(metadata),
                "published_at": published_at(metadata.get("time") if self.source == "xiaohongshu" else metadata.get("createTime")),
                "retrieved_at": utc_now(), "search_query": self.query, "content_type": kind}
        if post_type:
            post["source_post_type"] = post_type
        return post

    def run(self):
        try:
            candidates = self.candidates()
            self.execution["discovered_count"] = len(candidates)
            self.snapshot()
            seen = set()
            for candidate in candidates:
                if len(self.posts) >= MAX_BODY_READS or self.execution["attempted_count"] >= MAX_DETAIL_ATTEMPTS:
                    break
                if self.source == "nowcoder":
                    post_type = "feed" if candidate.get("rc_type") == 201 else "discuss"
                    post_id = str(candidate.get("uuid") or candidate.get("content_id") or "")
                else:
                    post_type, post_id = None, str(candidate.get("id") or "")
                    identity = (post_type, post_id)
                    # 翻页检索可能重复返回候选；在内容类型判断前去重，避免重复计入跳过数。
                    if not re.fullmatch(r"[A-Za-z0-9_-]{1,100}", post_id) or identity in seen:
                        continue
                    seen.add(identity)
                    if candidate["note_card"].get("type") not in (None, "normal"):
                        self.execution["skipped_count"] += 1
                        continue
                if self.source == "nowcoder":
                    identity = (post_type, post_id)
                    if not re.fullmatch(r"[A-Za-z0-9_-]{1,100}", post_id) or identity in seen:
                        continue
                    seen.add(identity)
                if time.monotonic() >= self.transport.deadline:
                    raise RetrievalFailure("timeout")
                self.execution["attempted_count"] += 1
                try:
                    post = self.detail(candidate, post_id, post_type)
                    if post:
                        self.posts.append(post)
                        if self.execution["reasons"]:
                            self.execution["status"] = "partial"
                    else:
                        self.execution["skipped_count"] += 1
                except RetrievalFailure as error:
                    self.fail(error)
                    self.execution["skipped_count"] += 1
                    if error.code in RESTRICTED or error.code == "timeout":
                        break
                self.snapshot()
                if len(self.posts) < MAX_BODY_READS and self.execution["attempted_count"] < MAX_DETAIL_ATTEMPTS:
                    time.sleep(self.delay)
        except RetrievalFailure as error:
            self.fail(error)
        except Exception:
            self.fail(RetrievalFailure("adapter_error"))
        return self.snapshot()


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stdin.reconfigure(encoding="utf-8")
    source = sys.argv[1]
    def emit(result):
        print(json.dumps(result, ensure_ascii=False), flush=True)
    try:
        request = json.loads(sys.stdin.read(4096))
        query = request["query"]
        if source not in ("nowcoder", "xiaohongshu") or not isinstance(query, str) or not 1 <= len(query) <= 210:
            raise RetrievalFailure("config_invalid")
        spider_dir = Path(os.environ["INTERVIEW_SPIDER_DIR"]).resolve()
        cookies = load_cookies(spider_dir) if source == "xiaohongshu" else None
        module_name = "scrape_nowcoder" if source == "nowcoder" else "scrape_xhs"
        if not (spider_dir / (module_name + ".py")).is_file():
            raise RetrievalFailure("dependency_missing")
        sys.path.insert(0, str(spider_dir))
        try:
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                crawler = importlib.import_module(module_name)
        except (ImportError, SystemExit):
            raise RetrievalFailure("dependency_missing") from None
        adapter = Adapter(source, query, crawler, CheckedRequests(source, time.monotonic() + 180), cookies, emit)
        adapter.run()
    except Exception as error:
        code = error.code if isinstance(error, RetrievalFailure) else "adapter_error"
        emit({"posts": [], "execution": {"source": source,
              "status": "restricted" if code in RESTRICTED else "failed",
              "reasons": [{"code": code, "message": MESSAGES[code]}],
              "discovered_count": 0, "attempted_count": 0, "returned_count": 0, "skipped_count": 0}})


if __name__ == "__main__":
    main()
