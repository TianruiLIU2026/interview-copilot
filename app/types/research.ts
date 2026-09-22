export type ResearchRequest = { company: string; jobTitle: string };
export type InterviewSource = "nowcoder" | "xiaohongshu";

export type InterviewPost = {
  source: InterviewSource;
  source_post_id: string;
  source_post_type?: "feed" | "discuss";
  url: string;
  title: string;
  content_text: string;
  author: string | null;
  published_at: string | null;
  retrieved_at: string;
  search_query: string;
  content_type: "text" | "image_text";
};

export type PlatformExecution = {
  source: InterviewSource;
  status: "success" | "partial" | "restricted" | "failed";
  reasons: Array<{ code: string; message: string }>;
  discovered_count: number;
  attempted_count: number;
  returned_count: number;
  skipped_count: number;
};

export type PlatformResult = { posts: InterviewPost[]; execution: PlatformExecution };
export type ResearchResponse = {
  posts: InterviewPost[];
  execution: {
    status: "success" | "partial" | "failed";
    platforms: PlatformExecution[];
    duration_ms?: number;
  };
};
