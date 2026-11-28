# DataPrep question bank source audit

**Audit date:** 2026-11-14  
**Source archive:** `C:\Users\LALIT\Desktop\NPTEL Data.zip`  
**Scope:** Local archive inspection and PDF text extraction only. No Supabase connection, SQL execution, import, or publishing was performed.

## Executive result

The supplied archive contains 54 PDFs mapped by their folder names to all 12 requested weeks. All 54 PDFs opened and yielded extractable text. The archive is therefore a usable source for generating original, cited question candidates, subject to the sparse-page caveat below.

There are 1,036 PDF pages; 134 pages (12.9%) yielded fewer than 80 extracted characters. The sparse pages are concentrated in Weeks 8–10 and may contain image-based diagrams, tables, or slide content that text extraction did not capture. OCR tools were not available during this audit. Questions must not cite sparse pages unless the cited fact is independently supported by readable source text. Page references in the import data are 1-based PDF page indexes, not verified printed page numbers.

The archive's filenames support a preliminary topic map, not a fully verified official syllabus. The actual question records must cite a specific source file and page. Question generation, validation, database import, and publication are tracked separately in the other question-bank reports.

## Archive and extraction results

| Week | PDF count | PDF pages | Extracted characters | Sparse pages (<80 chars) | Filename-supported topic coverage |
|---:|---:|---:|---:|---:|---|
| 1 | 5 | 117 | 32,133 | 14 | Data science, AI/ML, datasets, Google Colab, Python |
| 2 | 5 | 111 | 28,411 | 7 | Statistics, descriptive/inferential statistics, probability, hypothesis |
| 3 | 5 | 94 | 28,863 | 8 | Data types, operators, decisions, loops, functions |
| 4 | 5 | 110 | 36,214 | 2 | Lists, dictionaries, sets, strings, tuples |
| 5 | 5 | 74 | 19,973 | 0 | Error handling, files, modules/packages, object-oriented programming |
| 6 | 5 | 75 | 19,231 | 4 | NumPy arrays/exercises, Pandas |
| 7 | 4 | 75 | 18,967 | 5 | Data storage/merging, scikit-learn, TensorFlow/Keras/PyTorch, visualization |
| 8 | 4 | 60 | 11,461 | 20 | Image/text preprocessing, feature selection, missing values, scaling/standardizing |
| 9 | 5 | 105 | 14,875 | 32 | Machine learning, decision trees, KNN, linear regression, performance measures |
| 10 | 5 | 124 | 23,496 | 29 | ANN, hierarchical clustering, logistic regression, unsupervised learning |
| 11 | 3 | 51 | 10,412 | 9 | Deep learning, image classification, text classification |
| 12 | 3 | 40 | 16,671 | 4 | Machine-learning project, end-to-end regression, conclusion |
| **Total** | **54** | **1,036** | **260,707** | **134** | All 12 weeks have at least one source PDF |

## Week-wise source files

| Week | Source PDF filenames |
|---:|---|
| 1 | `AI, Machine Learning and Data Science.pdf`; `Introduction to Data Science.pdf`; `Introduction to Dataset.pdf`; `Introduction to Google Colab.pdf`; `Introduction to Python.pdf` |
| 2 | `Descriptive Statistics.pdf`; `Inferential Statistics.pdf`; `Introduction to Hypothesis.pdf`; `Introduction to Probability.pdf`; `Introduction to Statistics.pdf` |
| 3 | `Data Types_W3_L1.pdf`; `Decision making_Loops in Python.pdf`; `Functions in Python_1.pdf`; `Functions in Python_2.pdf`; `Operators in python.pdf` |
| 4 | `Dictionary.pdf`; `List.pdf`; `Set.pdf`; `String Datatype.pdf`; `Tuple.pdf` |
| 5 | `Error Handling.pdf`; `File Handling.pdf`; `Modules and Packages.pdf`; `Object Oriented Programming Part-1.pdf`; `Object Oriented Programming Part-2.pdf` |
| 6 | `Numpy Array-Part 1.pdf`; `Numpy Array-Part 2.pdf`; `Numpy Exercises.pdf`; `Pandas-Part1.pdf`; `Pandas-Part2.pdf` |
| 7 | `Data Storage and Merging.pdf`; `Scikit Learn.pdf`; `Tensorflow, Keras and PyTorch.pdf`; `Visualization using Matplotlib and Seaborn.pdf` |
| 8 | `Data Preprocessing for image and text.pdf`; `Feature Selection.pdf`; `Missing Values.pdf`; `Scaling Standardarizing.pdf` |
| 9 | `Decision Tree.pdf`; `KNN.pdf`; `Linear Regression.pdf`; `Machine Learning.pdf`; `Performance Measures.pdf` |
| 10 | `ANN.pdf`; `Hierarchical Clustering.pdf`; `Important_Concepts.pdf`; `Logistic_Regression.pdf`; `Unsupervised_Learning.pdf` |
| 11 | `Deep Learning.pdf`; `Image Classification.pdf`; `Text Classification.pdf` |
| 12 | `Conclusion.pdf`; `End-to-end project_Regression.pdf`; `Machine Learning Project.pdf` |

## Source handling and known gaps

- The ZIP was read locally and extracted only to a temporary directory for text inspection; original project materials were not overwritten.
- A PDF page's extracted text is not proof that all visual content on that page was captured. The 134 sparse pages require manual visual review or OCR before they can support a question.
- Source references use the exact PDF basename and 1-based PDF page index. Printed page labels were not reconciled.
- Topic names above are a filename-based inventory. More granular subtopics must be taken from actual readable page text when assigning question topics.
- The project database may not yet contain these PDFs. The current question interchange format therefore uses source filenames; a staging importer must map those names to actual `materials.id` values before import.
- Rights to create derivative MCQs from the supplied PDFs were confirmed by the user. Questions should still be independently worded and should not reproduce substantial source passages or existing assessment questions.
- No remote Storage contents, live database question counts, or official source syllabus were inspected.
