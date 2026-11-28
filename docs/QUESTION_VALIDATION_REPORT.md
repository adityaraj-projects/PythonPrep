# DataPrep question validation report

**Date:** 2026-11-28  
**Status:** Local banks are prepared for all 12 weeks; remote imports/publication are not verified for Weeks 2–6.

## Bank inventory

| Weeks | Questions | Per-week split | Validation |
|---|---:|---|---|
| 1 | 100 | 30 easy / 40 medium / 30 hard | Passed structure, citations, duplicate, and option checks |
| 2–6 | 500 | 30 easy / 40 medium / 30 hard each | Passed structure, citations, duplicate, and option checks |
| 7–12 | 600 | 30 easy / 40 medium / 30 hard each | Passed structure and duplicate checks; sparse-page citations flagged below |
| **Total** | **1,200** | **100 per week** | **All local banks present** |

## Weeks 2–6

Each bank contains 100 questions, 100 distinct IDs, a 30/40/30 difficulty split, four distinct options, an answer, an explanation, a PDF filename, and a 1-based source-page citation. The targeted validator reported no errors or duplicate stems for these weeks.

Week 2 topics: Introduction to Statistics; Descriptive Statistics; Inferential Statistics; Hypothesis Testing; Probability.  
Week 3 topics: Python Data Types and I/O; Python Decisions and Loops; Python Function Basics; Python Function Arguments; Python Operators and Precedence.  
Week 4 topics: Python Dictionaries; Python Lists; Python Sets; Python Strings; Python Tuples.  
Week 5 topics: Python Exceptions and Error Handling; Python File Handling; Python Modules and Packages; Python OOP Classes and Objects; Python Inheritance and Polymorphism.  
Week 6 topics: NumPy Arrays and Attributes; NumPy Slicing, Views, and Iteration; NumPy Random, Permutations, and Broadcasting; Pandas Series and DataFrames; Pandas Splitting and Grouping.

## Existing bank citations

The validator reports sparse extracted source pages for four Week 7 questions, one Week 9 question, three Week 10 questions, three Week 11 questions, and one Week 12 question. Their cited pages contain the relevant terms but less than 80 extracted characters. Review those citations against the PDF page images before re-importing those banks.

Structural validation checks formatting, source-page presence, nonduplicate stems, distinct options, and difficulty totals. It does not replace a human review of every answer and explanation.
