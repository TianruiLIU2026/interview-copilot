export default function Home() {
  return (
    <main className="min-h-screen px-6 py-10">
      <section className="mx-auto flex w-full max-w-5xl flex-col gap-10">
        <div className="max-w-3xl">
          <p className="text-sm font-medium uppercase tracking-wide text-slate-500">Sprint 1 Prototype</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-normal text-slate-950">
            Interview Copilot
          </h1>
          <p className="mt-4 text-lg leading-8 text-slate-700">
            Upload a resume and job description to preview a structured interview preparation report.
          </p>
        </div>

        <form action="/result" className="grid gap-5 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <div className="grid gap-5 md:grid-cols-2">
            <label className="flex min-h-56 cursor-pointer flex-col justify-between rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 transition hover:border-slate-400 hover:bg-white">
              <span>
                <span className="block text-base font-medium text-slate-950">Resume Upload</span>
                <span className="mt-2 block text-sm leading-6 text-slate-600">
                  Add your resume file for the mock analysis flow.
                </span>
              </span>
              <input
                className="mt-6 block w-full text-sm text-slate-700 file:mr-4 file:rounded-md file:border-0 file:bg-slate-950 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-slate-800"
                type="file"
                name="resume"
                accept=".pdf,.docx"
              />
            </label>

            <label className="flex min-h-56 cursor-pointer flex-col justify-between rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 transition hover:border-slate-400 hover:bg-white">
              <span>
                <span className="block text-base font-medium text-slate-950">
                  Job Description Upload
                </span>
                <span className="mt-2 block text-sm leading-6 text-slate-600">
                  Add the target JD to generate a demo preparation result.
                </span>
              </span>
              <input
                className="mt-6 block w-full text-sm text-slate-700 file:mr-4 file:rounded-md file:border-0 file:bg-slate-950 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-slate-800"
                type="file"
                name="jobDescription"
                accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,image/png,image/jpeg"
              />
            </label>
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-600">
              Prototype only. No files are uploaded or stored.
            </p>
            <button
              className="inline-flex h-11 items-center justify-center rounded-md bg-slate-950 px-6 text-sm font-medium text-white transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
              type="submit"
            >
              Analyze
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
