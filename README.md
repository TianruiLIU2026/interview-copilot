# Interview Copilot

Interview Copilot is an AI-powered interview preparation workspace.

Users upload a Resume and a Job Description, then receive structured interview preparation within minutes.

## Features

Current MVP:

- Resume Upload
- JD Upload
- Company Intelligence
- Role Analysis & Knowledge Map
- Interview Strategy
- Interview Questions & Preparation

## Current Stage

Sprint 1 is currently in development.

The current focus is validating the core analysis flow:

- Upload a resume.
- Upload a job description.
- Click Analyze.
- Show structured interview preparation.

This repository is currently initialized only. Business features are intentionally not implemented yet.

## Tech Stack

- Frontend: Next.js, TypeScript, Tailwind CSS
- Backend: Next.js API Routes when needed
- LLM: OpenAI API, not connected yet
- Database: none for Sprint 1
- Authentication: none for Sprint 1
- Deployment: Vercel

## Getting Started

Install dependencies:

```bash
pnpm install
```

Run the development server:

```bash
pnpm dev
```

Open `http://localhost:3000`.

## Project Principles

- Keep it simple.
- Build MVP first.
- Avoid premature architecture.
- Add database, login, and persistence only when the product needs them.

## Repository

GitHub: https://github.com/TianruiLIU2026/interview-copilot.git
