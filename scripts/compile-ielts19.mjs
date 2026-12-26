#!/usr/bin/env node
/**
 * Deterministically compiles Cambridge IELTS Academic 19 (Tests 1–4: ie19-1..ie19-4)
 * into data/exams/ielts/*.json using exported page manifests + verified official
 * Cambridge Answer Keys (PDF pp. 119–126).
 *
 * Usage:
 *   node scripts/compile-ielts19.mjs
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const MANIFEST_DIR = path.join(ROOT, "work", "ielts", "manifests");
const OUT_DIR = path.join(ROOT, "data", "exams", "ielts");

const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"];

function letters(from, to) {
  const start = from.toUpperCase().charCodeAt(0);
  const end = to.toUpperCase().charCodeAt(0);
  const out = [];
  for (let c = start; c <= end; c++) {
    const ch = String.fromCharCode(c);
    out.push({ id: ch.toLowerCase(), text: ch });
  }
  return out;
}

function romans(count) {
  return ROMAN.slice(0, count).map((r) => ({ id: r, text: r }));
}

const TFNG_OPTS = [
  { id: "true", text: "TRUE" },
  { id: "false", text: "FALSE" },
  { id: "not_given", text: "NOT GIVEN" },
];

const YNNG_OPTS = [
  { id: "yes", text: "YES" },
  { id: "no", text: "NO" },
  { id: "not_given", text: "NOT GIVEN" },
];

function fill(partId, num, answers, label = "Fill in the blank") {
  return {
    id: `${partId}-q${num}`,
    number: num,
    type: "fill_blank",
    prompt: `Q${num} · ${label}`,
    acceptedAnswers: Array.isArray(answers) ? answers : [answers],
  };
}

function mcq(partId, num, opts, answer, label) {
  const ansId = answer.toLowerCase().replace(/\s+/g, "_");
  return {
    id: `${partId}-q${num}`,
    number: num,
    type: "mcq",
    optionStyle: "abc_horizontal",
    prompt: `Q${num} · ${label}`,
    options: opts,
    answer: ansId,
  };
}

function eitherOrderPair(partId, n1, n2, ans1, ans2, range = "A–E") {
  const accepted = [ans1.toUpperCase(), ans2.toUpperCase()];
  return [
    fill(partId, n1, accepted, `Choose TWO letters (${range}, either order)`),
    fill(partId, n2, accepted, `Choose TWO letters (${range}, either order)`),
  ];
}

function tfng(partId, num, answer) {
  return mcq(partId, num, TFNG_OPTS, answer, "TRUE / FALSE / NOT GIVEN");
}

function ynng(partId, num, answer) {
  return mcq(partId, num, YNNG_OPTS, answer, "YES / NO / NOT GIVEN");
}

function writingTask(partId, num, minWords) {
  return {
    id: `${partId}-q${num}`,
    number: num,
    type: "fill_blank",
    prompt: `Writing Task ${num} — Write at least ${minWords} words.`,
    acceptedAnswers: ["Manual grading — teacher review required"],
  };
}

function buildTest1Parts() {
  return [
    {
      id: "l-p1",
      title: "Listening - Part 1",
      instruction: "Questions 1–10. Listen and complete the notes/table below.",
      questions: [
        fill("l-p1", 1, ["69", "sixty-nine"]),
        fill("l-p1", 2, ["stream"]),
        fill("l-p1", 3, ["data"]),
        fill("l-p1", 4, ["map"]),
        fill("l-p1", 5, ["visitors"]),
        fill("l-p1", 6, ["sounds"]),
        fill("l-p1", 7, ["freedom"]),
        fill("l-p1", 8, ["skills"]),
        fill("l-p1", 9, ["4.95", "£4.95"]),
        fill("l-p1", 10, ["leaders"]),
      ],
    },
    {
      id: "l-p2",
      title: "Listening - Part 2",
      instruction: "Questions 11–20. Choose the correct letter for each question.",
      questions: [
        mcq("l-p2", 11, letters("A", "C"), "B", "Choose A–C"),
        mcq("l-p2", 12, letters("A", "C"), "A", "Choose A–C"),
        mcq("l-p2", 13, letters("A", "C"), "B", "Choose A–C"),
        mcq("l-p2", 14, letters("A", "C"), "C", "Choose A–C"),
        mcq("l-p2", 15, letters("A", "C"), "A", "Choose A–C"),
        mcq("l-p2", 16, letters("A", "C"), "A", "Choose A–C"),
        mcq("l-p2", 17, letters("A", "I"), "C", "Map labelling (A–I)"),
        mcq("l-p2", 18, letters("A", "I"), "A", "Map labelling (A–I)"),
        mcq("l-p2", 19, letters("A", "I"), "G", "Map labelling (A–I)"),
        mcq("l-p2", 20, letters("A", "I"), "E", "Map labelling (A–I)"),
      ],
    },
    {
      id: "l-p3",
      title: "Listening - Part 3",
      instruction: "Questions 21–30. Choose TWO letters (21–24) and match A–H (25–30).",
      questions: [
        ...eitherOrderPair("l-p3", 21, 22, "B", "D", "A–E"),
        ...eitherOrderPair("l-p3", 23, 24, "A", "E", "A–E"),
        mcq("l-p3", 25, letters("A", "H"), "D", "Match A–H"),
        mcq("l-p3", 26, letters("A", "H"), "G", "Match A–H"),
        mcq("l-p3", 27, letters("A", "H"), "C", "Match A–H"),
        mcq("l-p3", 28, letters("A", "H"), "B", "Match A–H"),
        mcq("l-p3", 29, letters("A", "H"), "F", "Match A–H"),
        mcq("l-p3", 30, letters("A", "H"), "H", "Match A–H"),
      ],
    },
    {
      id: "l-p4",
      title: "Listening - Part 4",
      instruction: "Questions 31–40. Complete the notes below (ONE WORD ONLY).",
      questions: [
        fill("l-p4", 31, ["walls"]),
        fill("l-p4", 32, ["son"]),
        fill("l-p4", 33, ["fuel"]),
        fill("l-p4", 34, ["oxygen"]),
        fill("l-p4", 35, ["rectangular"]),
        fill("l-p4", 36, ["lamps"]),
        fill("l-p4", 37, ["family"]),
        fill("l-p4", 38, ["winter"]),
        fill("l-p4", 39, ["soil"]),
        fill("l-p4", 40, ["rain"]),
      ],
    },
    {
      id: "r-p1",
      title: "Reading - Passage 1",
      instruction: "Questions 1–13. TRUE/FALSE/NOT GIVEN (1–7) and note completion (8–13).",
      questions: [
        tfng("r-p1", 1, "FALSE"),
        tfng("r-p1", 2, "FALSE"),
        tfng("r-p1", 3, "NOT GIVEN"),
        tfng("r-p1", 4, "FALSE"),
        tfng("r-p1", 5, "NOT GIVEN"),
        tfng("r-p1", 6, "TRUE"),
        tfng("r-p1", 7, "TRUE"),
        fill("r-p1", 8, ["paint"]),
        fill("r-p1", 9, ["topspin"]),
        fill("r-p1", 10, ["training"]),
        fill("r-p1", 11, ["intestines", "gut"]),
        fill("r-p1", 12, ["weights"]),
        fill("r-p1", 13, ["grips"]),
      ],
    },
    {
      id: "r-p2",
      title: "Reading - Passage 2",
      instruction: "Questions 14–26. Match paragraphs (14–19), choose TWO letters (20–23), complete summary (24–26).",
      questions: [
        mcq("r-p2", 14, letters("A", "G"), "D", "Match paragraph A–G"),
        mcq("r-p2", 15, letters("A", "G"), "G", "Match paragraph A–G"),
        mcq("r-p2", 16, letters("A", "G"), "C", "Match paragraph A–G"),
        mcq("r-p2", 17, letters("A", "G"), "A", "Match paragraph A–G"),
        mcq("r-p2", 18, letters("A", "G"), "G", "Match paragraph A–G"),
        mcq("r-p2", 19, letters("A", "G"), "B", "Match paragraph A–G"),
        ...eitherOrderPair("r-p2", 20, 21, "B", "D", "A–E"),
        ...eitherOrderPair("r-p2", 22, 23, "C", "E", "A–E"),
        fill("r-p2", 24, ["grain"]),
        fill("r-p2", 25, ["punishment"]),
        fill("r-p2", 26, ["ransom"]),
      ],
    },
    {
      id: "r-p3",
      title: "Reading - Passage 3",
      instruction: "Questions 27–40. Match headings (27–32), multiple choice (33–36), YES/NO/NOT GIVEN (37–40).",
      questions: [
        mcq("r-p3", 27, romans(8), "iii", "Match heading i–viii"),
        mcq("r-p3", 28, romans(8), "viii", "Match heading i–viii"),
        mcq("r-p3", 29, romans(8), "vi", "Match heading i–viii"),
        mcq("r-p3", 30, romans(8), "v", "Match heading i–viii"),
        mcq("r-p3", 31, romans(8), "vii", "Match heading i–viii"),
        mcq("r-p3", 32, romans(8), "i", "Match heading i–viii"),
        mcq("r-p3", 33, letters("A", "D"), "C", "Choose A–D"),
        mcq("r-p3", 34, letters("A", "D"), "A", "Choose A–D"),
        mcq("r-p3", 35, letters("A", "D"), "B", "Choose A–D"),
        mcq("r-p3", 36, letters("A", "D"), "D", "Choose A–D"),
        ynng("r-p3", 37, "YES"),
        ynng("r-p3", 38, "NOT GIVEN"),
        ynng("r-p3", 39, "NO"),
        ynng("r-p3", 40, "YES"),
      ],
    },
    {
      id: "w-t1",
      title: "Writing - Task 1",
      instruction: "You should spend about 20 minutes on this task. Write at least 150 words.",
      questions: [writingTask("w-t1", 1, 150)],
    },
    {
      id: "w-t2",
      title: "Writing - Task 2",
      instruction: "You should spend about 40 minutes on this task. Write at least 250 words.",
      questions: [writingTask("w-t2", 2, 250)],
    },
  ];
}

function buildTest2Parts() {
  return [
    {
      id: "l-p1",
      title: "Listening - Part 1",
      instruction: "Questions 1–10. Complete the notes below.",
      questions: [
        fill("l-p1", 1, ["Mathieson"]),
        fill("l-p1", 2, ["beginners"]),
        fill("l-p1", 3, ["college"]),
        fill("l-p1", 4, ["New"]),
        fill("l-p1", 5, ["11", "11 am", "11am", "eleven"]),
        fill("l-p1", 6, ["instrument"]),
        fill("l-p1", 7, ["ear"]),
        fill("l-p1", 8, ["clapping"]),
        fill("l-p1", 9, ["recording"]),
        fill("l-p1", 10, ["alone"]),
      ],
    },
    {
      id: "l-p2",
      title: "Listening - Part 2",
      instruction: "Questions 11–20. Multiple choice (11–16) and matching A–F (17–20).",
      questions: [
        mcq("l-p2", 11, letters("A", "C"), "A", "Choose A–C"),
        mcq("l-p2", 12, letters("A", "C"), "B", "Choose A–C"),
        mcq("l-p2", 13, letters("A", "C"), "A", "Choose A–C"),
        mcq("l-p2", 14, letters("A", "C"), "B", "Choose A–C"),
        mcq("l-p2", 15, letters("A", "C"), "C", "Choose A–C"),
        mcq("l-p2", 16, letters("A", "C"), "A", "Choose A–C"),
        mcq("l-p2", 17, letters("A", "F"), "C", "Match A–F"),
        mcq("l-p2", 18, letters("A", "F"), "E", "Match A–F"),
        mcq("l-p2", 19, letters("A", "F"), "F", "Match A–F"),
        mcq("l-p2", 20, letters("A", "F"), "D", "Match A–F"),
      ],
    },
    {
      id: "l-p3",
      title: "Listening - Part 3",
      instruction: "Questions 21–30. Choose TWO letters (21–24) and match A–H (25–30).",
      questions: [
        ...eitherOrderPair("l-p3", 21, 22, "B", "E", "A–E"),
        ...eitherOrderPair("l-p3", 23, 24, "B", "C", "A–E"),
        mcq("l-p3", 25, letters("A", "H"), "E", "Match A–H"),
        mcq("l-p3", 26, letters("A", "H"), "B", "Match A–H"),
        mcq("l-p3", 27, letters("A", "H"), "A", "Match A–H"),
        mcq("l-p3", 28, letters("A", "H"), "G", "Match A–H"),
        mcq("l-p3", 29, letters("A", "H"), "C", "Match A–H"),
        mcq("l-p3", 30, letters("A", "H"), "H", "Match A–H"),
      ],
    },
    {
      id: "l-p4",
      title: "Listening - Part 4",
      instruction: "Questions 31–40. Complete the notes below (ONE WORD ONLY).",
      questions: [
        fill("l-p4", 31, ["move"]),
        fill("l-p4", 32, ["short"]),
        fill("l-p4", 33, ["discs", "disks"]),
        fill("l-p4", 34, ["oxygen"]),
        fill("l-p4", 35, ["tube"]),
        fill("l-p4", 36, ["temperatures"]),
        fill("l-p4", 37, ["protein"]),
        fill("l-p4", 38, ["space"]),
        fill("l-p4", 39, ["seaweed"]),
        fill("l-p4", 40, ["endangered"]),
      ],
    },
    {
      id: "r-p1",
      title: "Reading - Passage 1",
      instruction: "Questions 1–13. Note completion (1–6) and TRUE/FALSE/NOT GIVEN (7–13).",
      questions: [
        fill("r-p1", 1, ["piston"]),
        fill("r-p1", 2, ["coal"]),
        fill("r-p1", 3, ["workshops"]),
        fill("r-p1", 4, ["labour", "labor"]),
        fill("r-p1", 5, ["quality"]),
        fill("r-p1", 6, ["railways"]),
        tfng("r-p1", 7, "NOT GIVEN"),
        tfng("r-p1", 8, "FALSE"),
        tfng("r-p1", 9, "NOT GIVEN"),
        tfng("r-p1", 10, "TRUE"),
        tfng("r-p1", 11, "TRUE"),
        tfng("r-p1", 12, "NOT GIVEN"),
        tfng("r-p1", 13, "FALSE"),
      ],
    },
    {
      id: "r-p2",
      title: "Reading - Passage 2",
      instruction: "Questions 14–26. Match paragraphs (14–18), complete summary (19–22), choose TWO letters (23–26).",
      questions: [
        mcq("r-p2", 14, letters("A", "F"), "D", "Match paragraph A–F"),
        mcq("r-p2", 15, letters("A", "F"), "F", "Match paragraph A–F"),
        mcq("r-p2", 16, letters("A", "F"), "A", "Match paragraph A–F"),
        mcq("r-p2", 17, letters("A", "F"), "C", "Match paragraph A–F"),
        mcq("r-p2", 18, letters("A", "F"), "F", "Match paragraph A–F"),
        fill("r-p2", 19, ["injury"]),
        fill("r-p2", 20, ["serves"]),
        fill("r-p2", 21, ["excitement"]),
        fill("r-p2", 22, ["Visualisation", "Visualization"]),
        ...eitherOrderPair("r-p2", 23, 24, "B", "D", "A–E"),
        ...eitherOrderPair("r-p2", 25, 26, "A", "E", "A–E"),
      ],
    },
    {
      id: "r-p3",
      title: "Reading - Passage 3",
      instruction: "Questions 27–40. YES/NO/NOT GIVEN (27–32), multiple choice (33–36), summary A–G (37–40).",
      questions: [
        ynng("r-p3", 27, "YES"),
        ynng("r-p3", 28, "NOT GIVEN"),
        ynng("r-p3", 29, "NO"),
        ynng("r-p3", 30, "NOT GIVEN"),
        ynng("r-p3", 31, "NO"),
        ynng("r-p3", 32, "YES"),
        mcq("r-p3", 33, letters("A", "D"), "B", "Choose A–D"),
        mcq("r-p3", 34, letters("A", "D"), "D", "Choose A–D"),
        mcq("r-p3", 35, letters("A", "D"), "C", "Choose A–D"),
        mcq("r-p3", 36, letters("A", "D"), "A", "Choose A–D"),
        mcq("r-p3", 37, letters("A", "G"), "B", "Choose A–G"),
        mcq("r-p3", 38, letters("A", "G"), "E", "Choose A–G"),
        mcq("r-p3", 39, letters("A", "G"), "C", "Choose A–G"),
        mcq("r-p3", 40, letters("A", "G"), "G", "Choose A–G"),
      ],
    },
    {
      id: "w-t1",
      title: "Writing - Task 1",
      instruction: "You should spend about 20 minutes on this task. Write at least 150 words.",
      questions: [writingTask("w-t1", 1, 150)],
    },
    {
      id: "w-t2",
      title: "Writing - Task 2",
      instruction: "You should spend about 40 minutes on this task. Write at least 250 words.",
      questions: [writingTask("w-t2", 2, 250)],
    },
  ];
}

function buildTest3Parts() {
  return [
    {
      id: "l-p1",
      title: "Listening - Part 1",
      instruction: "Questions 1–10. Complete the notes below.",
      questions: [
        fill("l-p1", 1, ["harbour", "harbor"]),
        fill("l-p1", 2, ["bridge"]),
        fill("l-p1", 3, ["3.30", "3:30", "three thirty", "half past three"]),
        fill("l-p1", 4, ["Rose"]),
        fill("l-p1", 5, ["sign"]),
        fill("l-p1", 6, ["purple"]),
        fill("l-p1", 7, ["samphire"]),
        fill("l-p1", 8, ["melon"]),
        fill("l-p1", 9, ["coconut"]),
        fill("l-p1", 10, ["strawberry"]),
      ],
    },
    {
      id: "l-p2",
      title: "Listening - Part 2",
      instruction: "Questions 11–20. Multiple choice (11–16) and choose TWO letters (17–20).",
      questions: [
        mcq("l-p2", 11, letters("A", "C"), "C", "Choose A–C"),
        mcq("l-p2", 12, letters("A", "C"), "B", "Choose A–C"),
        mcq("l-p2", 13, letters("A", "C"), "B", "Choose A–C"),
        mcq("l-p2", 14, letters("A", "C"), "A", "Choose A–C"),
        mcq("l-p2", 15, letters("A", "C"), "C", "Choose A–C"),
        mcq("l-p2", 16, letters("A", "C"), "A", "Choose A–C"),
        ...eitherOrderPair("l-p2", 17, 18, "D", "E", "A–E"),
        ...eitherOrderPair("l-p2", 19, 20, "B", "C", "A–E"),
      ],
    },
    {
      id: "l-p3",
      title: "Listening - Part 3",
      instruction: "Questions 21–30. Choose TWO letters (21–22), multiple choice (23–25), match A–H (26–30).",
      questions: [
        ...eitherOrderPair("l-p3", 21, 22, "B", "C", "A–E"),
        mcq("l-p3", 23, letters("A", "C"), "B", "Choose A–C"),
        mcq("l-p3", 24, letters("A", "C"), "A", "Choose A–C"),
        mcq("l-p3", 25, letters("A", "C"), "C", "Choose A–C"),
        mcq("l-p3", 26, letters("A", "H"), "C", "Match A–H"),
        mcq("l-p3", 27, letters("A", "H"), "A", "Match A–H"),
        mcq("l-p3", 28, letters("A", "H"), "H", "Match A–H"),
        mcq("l-p3", 29, letters("A", "H"), "E", "Match A–H"),
        mcq("l-p3", 30, letters("A", "H"), "F", "Match A–H"),
      ],
    },
    {
      id: "l-p4",
      title: "Listening - Part 4",
      instruction: "Questions 31–40. Complete the notes below (ONE WORD ONLY).",
      questions: [
        fill("l-p4", 31, ["clothing"]),
        fill("l-p4", 32, ["mouths"]),
        fill("l-p4", 33, ["salt"]),
        fill("l-p4", 34, ["toothpaste"]),
        fill("l-p4", 35, ["fertilisers", "fertilizers"]),
        fill("l-p4", 36, ["nutrients"]),
        fill("l-p4", 37, ["growth"]),
        fill("l-p4", 38, ["weight"]),
        fill("l-p4", 39, ["acid"]),
        fill("l-p4", 40, ["society"]),
      ],
    },
    {
      id: "r-p1",
      title: "Reading - Passage 1",
      instruction: "Questions 1–13. TRUE/FALSE/NOT GIVEN (1–7) and note completion (8–13).",
      questions: [
        tfng("r-p1", 1, "FALSE"),
        tfng("r-p1", 2, "TRUE"),
        tfng("r-p1", 3, "NOT GIVEN"),
        tfng("r-p1", 4, "TRUE"),
        tfng("r-p1", 5, "NOT GIVEN"),
        tfng("r-p1", 6, "FALSE"),
        tfng("r-p1", 7, "TRUE"),
        fill("r-p1", 8, ["grain"]),
        fill("r-p1", 9, ["water"]),
        fill("r-p1", 10, ["forests"]),
        fill("r-p1", 11, ["drought"]),
        fill("r-p1", 12, ["erosion"]),
        fill("r-p1", 13, ["desert"]),
      ],
    },
    {
      id: "r-p2",
      title: "Reading - Passage 2",
      instruction: "Questions 14–26. Match paragraphs (14–20), summary (21–24), choose TWO letters (25–26).",
      questions: [
        mcq("r-p2", 14, letters("A", "G"), "D", "Match paragraph A–G"),
        mcq("r-p2", 15, letters("A", "G"), "A", "Match paragraph A–G"),
        mcq("r-p2", 16, letters("A", "G"), "C", "Match paragraph A–G"),
        mcq("r-p2", 17, letters("A", "G"), "B", "Match paragraph A–G"),
        mcq("r-p2", 18, letters("A", "G"), "G", "Match paragraph A–G"),
        mcq("r-p2", 19, letters("A", "G"), "F", "Match paragraph A–G"),
        mcq("r-p2", 20, letters("A", "G"), "B", "Match paragraph A–G"),
        fill("r-p2", 21, ["flesh"]),
        fill("r-p2", 22, ["bones", "skeletons"]),
        fill("r-p2", 23, ["traps"]),
        fill("r-p2", 24, ["poachers"]),
        ...eitherOrderPair("r-p2", 25, 26, "A", "C", "A–E"),
      ],
    },
    {
      id: "r-p3",
      title: "Reading - Passage 3",
      instruction: "Questions 27–40. Multiple choice (27–31), summary A–J (32–35), YES/NO/NOT GIVEN (36–40).",
      questions: [
        mcq("r-p3", 27, letters("A", "D"), "B", "Choose A–D"),
        mcq("r-p3", 28, letters("A", "D"), "C", "Choose A–D"),
        mcq("r-p3", 29, letters("A", "D"), "D", "Choose A–D"),
        mcq("r-p3", 30, letters("A", "D"), "A", "Choose A–D"),
        mcq("r-p3", 31, letters("A", "D"), "D", "Choose A–D"),
        mcq("r-p3", 32, letters("A", "J"), "D", "Choose A–J"),
        mcq("r-p3", 33, letters("A", "J"), "F", "Choose A–J"),
        mcq("r-p3", 34, letters("A", "J"), "I", "Choose A–J"),
        mcq("r-p3", 35, letters("A", "J"), "B", "Choose A–J"),
        ynng("r-p3", 36, "NO"),
        ynng("r-p3", 37, "NOT GIVEN"),
        ynng("r-p3", 38, "YES"),
        ynng("r-p3", 39, "NOT GIVEN"),
        ynng("r-p3", 40, "NO"),
      ],
    },
    {
      id: "w-t1",
      title: "Writing - Task 1",
      instruction: "You should spend about 20 minutes on this task. Write at least 150 words.",
      questions: [writingTask("w-t1", 1, 150)],
    },
    {
      id: "w-t2",
      title: "Writing - Task 2",
      instruction: "You should spend about 40 minutes on this task. Write at least 250 words.",
      questions: [writingTask("w-t2", 2, 250)],
    },
  ];
}

function buildTest4Parts() {
  return [
    {
      id: "l-p1",
      title: "Listening - Part 1",
      instruction: "Questions 1–10. Complete the notes and table below.",
      questions: [
        fill("l-p1", 1, ["Kaeden"]),
        fill("l-p1", 2, ["locker", "lockers"]),
        fill("l-p1", 3, ["passport"]),
        fill("l-p1", 4, ["uniform"]),
        fill("l-p1", 5, ["third", "3rd"]),
        fill("l-p1", 6, ["0412 665 903", "0412665903"]),
        fill("l-p1", 7, ["yellow"]),
        fill("l-p1", 8, ["plastic"]),
        fill("l-p1", 9, ["ice"]),
        fill("l-p1", 10, ["gloves"]),
      ],
    },
    {
      id: "l-p2",
      title: "Listening - Part 2",
      instruction: "Questions 11–20. Choose TWO letters (11–14) and choose A–C (15–20).",
      questions: [
        ...eitherOrderPair("l-p2", 11, 12, "C", "E", "A–E"),
        ...eitherOrderPair("l-p2", 13, 14, "A", "D", "A–E"),
        mcq("l-p2", 15, letters("A", "C"), "A", "Match A–C"),
        mcq("l-p2", 16, letters("A", "C"), "B", "Match A–C"),
        mcq("l-p2", 17, letters("A", "C"), "C", "Match A–C"),
        mcq("l-p2", 18, letters("A", "C"), "A", "Match A–C"),
        mcq("l-p2", 19, letters("A", "C"), "C", "Choose A–C"),
        mcq("l-p2", 20, letters("A", "C"), "B", "Choose A–C"),
      ],
    },
    {
      id: "l-p3",
      title: "Listening - Part 3",
      instruction: "Questions 21–30. Multiple choice (21–25) and match A–G (26–30).",
      questions: [
        mcq("l-p3", 21, letters("A", "C"), "C", "Choose A–C"),
        mcq("l-p3", 22, letters("A", "C"), "C", "Choose A–C"),
        mcq("l-p3", 23, letters("A", "C"), "A", "Choose A–C"),
        mcq("l-p3", 24, letters("A", "C"), "B", "Choose A–C"),
        mcq("l-p3", 25, letters("A", "C"), "C", "Choose A–C"),
        mcq("l-p3", 26, letters("A", "G"), "D", "Match A–G"),
        mcq("l-p3", 27, letters("A", "G"), "F", "Match A–G"),
        mcq("l-p3", 28, letters("A", "G"), "A", "Match A–G"),
        mcq("l-p3", 29, letters("A", "G"), "C", "Match A–G"),
        mcq("l-p3", 30, letters("A", "G"), "G", "Match A–G"),
      ],
    },
    {
      id: "l-p4",
      title: "Listening - Part 4",
      instruction: "Questions 31–40. Complete the notes below (ONE WORD ONLY).",
      questions: [
        fill("l-p4", 31, ["competition"]),
        fill("l-p4", 32, ["food"]),
        fill("l-p4", 33, ["disease"]),
        fill("l-p4", 34, ["agriculture"]),
        fill("l-p4", 35, ["maps"]),
        fill("l-p4", 36, ["cattle"]),
        fill("l-p4", 37, ["speed"]),
        fill("l-p4", 38, ["monkeys"]),
        fill("l-p4", 39, ["fishing"]),
        fill("l-p4", 40, ["flooding"]),
      ],
    },
    {
      id: "r-p1",
      title: "Reading - Passage 1",
      instruction: "Questions 1–13. TRUE/FALSE/NOT GIVEN (1–6) and note completion (7–13).",
      questions: [
        tfng("r-p1", 1, "FALSE"),
        tfng("r-p1", 2, "TRUE"),
        tfng("r-p1", 3, "FALSE"),
        tfng("r-p1", 4, "NOT GIVEN"),
        tfng("r-p1", 5, "FALSE"),
        tfng("r-p1", 6, "TRUE"),
        fill("r-p1", 7, ["colonies"]),
        fill("r-p1", 8, ["spring"]),
        fill("r-p1", 9, ["endangered"]),
        fill("r-p1", 10, ["habitats"]),
        fill("r-p1", 11, ["Europe"]),
        fill("r-p1", 12, ["southern"]),
        fill("r-p1", 13, ["diet"]),
      ],
    },
    {
      id: "r-p2",
      title: "Reading - Passage 2",
      instruction: "Questions 14–26. Match paragraphs (14–17), match people (18–23), complete summary (24–26).",
      questions: [
        mcq("r-p2", 14, letters("A", "F"), "C", "Match paragraph A–F"),
        mcq("r-p2", 15, letters("A", "F"), "F", "Match paragraph A–F"),
        mcq("r-p2", 16, letters("A", "F"), "E", "Match paragraph A–F"),
        mcq("r-p2", 17, letters("A", "F"), "D", "Match paragraph A–F"),
        mcq("r-p2", 18, letters("A", "E"), "D", "Match person A–E"),
        mcq("r-p2", 19, letters("A", "E"), "B", "Match person A–E"),
        mcq("r-p2", 20, letters("A", "E"), "A", "Match person A–E"),
        mcq("r-p2", 21, letters("A", "E"), "E", "Match person A–E"),
        mcq("r-p2", 22, letters("A", "E"), "B", "Match person A–E"),
        mcq("r-p2", 23, letters("A", "E"), "C", "Match person A–E"),
        fill("r-p2", 24, ["waste"]),
        fill("r-p2", 25, ["machinery"]),
        fill("r-p2", 26, ["caution"]),
      ],
    },
    {
      id: "r-p3",
      title: "Reading - Passage 3",
      instruction: "Questions 27–40. Multiple choice (27–30), summary (31–35), YES/NO/NOT GIVEN (36–40).",
      questions: [
        mcq("r-p3", 27, letters("A", "D"), "C", "Choose A–D"),
        mcq("r-p3", 28, letters("A", "D"), "C", "Choose A–D"),
        mcq("r-p3", 29, letters("A", "D"), "B", "Choose A–D"),
        mcq("r-p3", 30, letters("A", "D"), "A", "Choose A–D"),
        fill("r-p3", 31, ["egalitarianism"]),
        fill("r-p3", 32, ["status"]),
        fill("r-p3", 33, ["hunting"]),
        fill("r-p3", 34, ["domineering"]),
        fill("r-p3", 35, ["autonomy"]),
        ynng("r-p3", 36, "NOT GIVEN"),
        ynng("r-p3", 37, "NO"),
        ynng("r-p3", 38, "YES"),
        ynng("r-p3", 39, "NOT GIVEN"),
        ynng("r-p3", 40, "NO"),
      ],
    },
    {
      id: "w-t1",
      title: "Writing - Task 1",
      instruction: "You should spend about 20 minutes on this task. Write at least 150 words.",
      questions: [writingTask("w-t1", 1, 150)],
    },
    {
      id: "w-t2",
      title: "Writing - Task 2",
      instruction: "You should spend about 40 minutes on this task. Write at least 250 words.",
      questions: [writingTask("w-t2", 2, 250)],
    },
  ];
}

const TESTS = [
  { id: "ie19-1", title: "IE19-1 — IELTS 19 (Test 1)", buildParts: buildTest1Parts },
  { id: "ie19-2", title: "IE19-2 — IELTS 19 (Test 2)", buildParts: buildTest2Parts },
  { id: "ie19-3", title: "IE19-3 — IELTS 19 (Test 3)", buildParts: buildTest3Parts },
  { id: "ie19-4", title: "IE19-4 — IELTS 19 (Test 4)", buildParts: buildTest4Parts },
];

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  for (const spec of TESTS) {
    const manifestPath = path.join(MANIFEST_DIR, `${spec.id}.manifest.json`);
    if (!fs.existsSync(manifestPath)) {
      throw new Error(`Missing manifest: ${manifestPath} (run export-ielts19-pages.py first)`);
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    const pageByPart = new Map();
    const audioByPart = new Map();
    for (const asset of manifest.assets) {
      if (asset.role === "part_scene") pageByPart.set(asset.partId, asset);
      if (asset.role === "part_audio") audioByPart.set(asset.partId, asset);
    }

    const parts = spec.buildParts().map((part) => {
      const pageAsset = pageByPart.get(part.id);
      const audioAsset = audioByPart.get(part.id);
      if (!pageAsset) {
        throw new Error(`${spec.id}: missing page asset for part ${part.id}`);
      }
      const outPart = {
        id: part.id,
        title: part.title,
        instruction: part.instruction,
        layout: "split_media_left",
        imagePath: pageAsset.objectKey,
        imageSize: { width: pageAsset.width, height: pageAsset.height },
        zoomable: true,
        ...(audioAsset ? { audioPath: audioAsset.objectKey } : {}),
        questions: part.questions,
      };
      return outPart;
    });

    const exam = {
      id: spec.id,
      level: "ielts",
      title: spec.title,
      durationMin: 150,
      schemaVersion: 2,
      status: "published",
      parts,
    };

    const outPath = path.join(OUT_DIR, `${spec.id}.json`);
    fs.writeFileSync(outPath, `${JSON.stringify(exam, null, 2)}\n`, "utf8");
    const qCount = parts.reduce((sum, p) => sum + p.questions.length, 0);
    console.log(`[OK] ${spec.id}: ${parts.length} parts, ${qCount} questions -> ${path.relative(ROOT, outPath)}`);
  }
}

main();
