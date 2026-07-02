# Decision Log

This document tracks important product decisions and why they were made.

## Decision 001: Sprint 1 will not use database or authentication

Reason:
Sprint 1 only needs to validate the core analysis workflow. Database, login, and persistence would slow down MVP delivery.

Decision:
Keep Sprint 1 stateless.

## Decision 002: Product is an interview preparation workspace, not a chatbot

Reason:
The user needs structured preparation for one interview, not open-ended conversation.

Decision:
Design the product around interview preparation modules instead of a general chat interface.

## Decision 003: Replace Resume Match Analysis with Interview Strategy

Reason:
A resume match score has limited practical value because hiring decisions are made by recruiters and interviewers.

The user needs to know how to position their experience, what to emphasize, what may be challenged, and how to prepare their story.

Decision:
Replace Resume Match Analysis with Interview Strategy.

## Decision 004: Support JD image upload at UI level

Reason:
Many job descriptions are saved as screenshots from job platforms, mobile apps, or chat messages.

Decision:
Allow JD upload to accept PNG, JPG, and JPEG in addition to PDF, DOCX, and TXT.
