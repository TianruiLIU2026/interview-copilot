"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import type { AnalyzeResponse } from "@/app/types/analysis";

function canReadAsPlainText(file: File) {
  return file.type.startsWith("text/") || file.name.toLowerCase().endsWith(".txt");
}

export default function Home() {
  const router = useRouter();
  const [resumeText, setResumeText] = useState("");
  const [jdText, setJdText] = useState("");
  const [resumeFileName, setResumeFileName] = useState("");
  const [jdFileName, setJdFileName] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  async function readTextFile(file: File, inputName: "resume" | "jd") {
    setError("");

    if (!canReadAsPlainText(file)) {
      setError("Sprint 1 only reads pasted text or .txt files. PDF, DOCX, and image parsing are not connected yet.");
      return;
    }

    const text = await file.text();

    if (inputName === "resume") {
      setResumeText(text);
      setResumeFileName(file.name);
      return;
    }

    setJdText(text);
    setJdFileName(file.name);
  }

  async function handleAnalyze(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!resumeText.trim()) {
      setError("Please paste resume text or upload a .txt resume file before analysis.");
      return;
    }

    if (!jdText.trim()) {
      setError("Please paste job description text or upload a .txt JD file before analysis.");
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          resumeText,
          jdText,
        }),
      });
      const data = (await response.json()) as AnalyzeResponse;

      if (!data.ok) {
        setError(data.error);
        return;
      }

      sessionStorage.setItem("interview-copilot-analysis", JSON.stringify(data.result));
      router.push("/result");
    } catch {
      setError("Analysis request failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="min-h-screen px-6 py-10">
      <section className="mx-auto flex w-full max-w-5xl flex-col gap-10">
        <div className="max-w-3xl">
          <p className="text-sm font-medium uppercase tracking-wide text-slate-500">Sprint 1 Prototype</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-normal text-slate-950">
            Interview Copilot
          </h1>
          <p className="mt-4 text-lg leading-8 text-slate-700">
            Paste your resume and job description to generate a structured interview preparation report.
          </p>
        </div>

        <form className="grid gap-5 rounded-lg border border-slate-200 bg-white p-5 shadow-sm" onSubmit={handleAnalyze}>
          <div className="grid gap-5 md:grid-cols-2">
            <label className="flex min-h-56 cursor-pointer flex-col justify-between rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 transition hover:border-slate-400 hover:bg-white">
              <span>
                <span className="block text-base font-medium text-slate-950">Resume Upload</span>
                <span className="mt-2 block text-sm leading-6 text-slate-600">
                  Optional for Sprint 1. Plain .txt files can fill the resume text below.
                </span>
              </span>
              <input
                className="mt-6 block w-full text-sm text-slate-700 file:mr-4 file:rounded-md file:border-0 file:bg-slate-950 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-slate-800"
                type="file"
                name="resume"
                accept=".txt,.pdf,.docx"
                onChange={(event) => {
                  const file = event.target.files?.[0];

                  if (file) {
                    void readTextFile(file, "resume");
                  }
                }}
              />
              {resumeFileName ? <span className="mt-3 text-xs text-slate-500">Loaded: {resumeFileName}</span> : null}
            </label>

            <label className="flex min-h-56 cursor-pointer flex-col justify-between rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 transition hover:border-slate-400 hover:bg-white">
              <span>
                <span className="block text-base font-medium text-slate-950">
                  Job Description Upload
                </span>
                <span className="mt-2 block text-sm leading-6 text-slate-600">
                  Optional for Sprint 1. Plain .txt files can fill the JD text below.
                </span>
              </span>
              <input
                className="mt-6 block w-full text-sm text-slate-700 file:mr-4 file:rounded-md file:border-0 file:bg-slate-950 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-slate-800"
                type="file"
                name="jobDescription"
                accept=".txt,.pdf,.docx,.png,.jpg,.jpeg,image/png,image/jpeg"
                onChange={(event) => {
                  const file = event.target.files?.[0];

                  if (file) {
                    void readTextFile(file, "jd");
                  }
                }}
              />
              {jdFileName ? <span className="mt-3 text-xs text-slate-500">Loaded: {jdFileName}</span> : null}
            </label>
          </div>

          <label className="grid gap-2">
            <span className="text-base font-medium text-slate-950">Resume Text</span>
            <textarea
              className="min-h-40 resize-y rounded-md border border-slate-300 bg-white px-4 py-3 text-sm leading-6 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              name="resumeText"
              onChange={(event) => setResumeText(event.target.value)}
              placeholder="Paste resume text..."
              value={resumeText}
            />
          </label>

          <label className="grid gap-2">
            <span className="text-base font-medium text-slate-950">Paste Job Description</span>
            <span className="text-sm leading-6 text-slate-600">
              Paste JD text here, or upload a plain .txt JD file above.
            </span>
            <textarea
              className="min-h-40 resize-y rounded-md border border-slate-300 bg-white px-4 py-3 text-sm leading-6 text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              name="jobDescriptionText"
              onChange={(event) => setJdText(event.target.value)}
              placeholder="Paste job description text..."
              value={jdText}
            />
          </label>

          {error ? (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-700">
              {error}
            </div>
          ) : null}

          <div className="flex flex-col gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-600">
              Sprint 1 uses pasted text only. No files are uploaded or stored.
            </p>
            <button
              className="inline-flex h-11 items-center justify-center rounded-md bg-slate-950 px-6 text-sm font-medium text-white transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-400"
              disabled={isLoading}
              type="submit"
            >
              {isLoading ? "Analyzing..." : "Analyze"}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
