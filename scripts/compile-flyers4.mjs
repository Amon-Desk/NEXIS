#!/usr/bin/env node
/**
 * Deterministically compiles Cambridge A2 Flyers 4 (3 tests: fl4-01, fl4-02, fl4-03)
 * from verified official Answer Keys + R2 manifests into canonical schemaVersion 2
 * ExamData JSONs under data/exams/flyers/.
 *
 * Usage:
 *   node scripts/compile-flyers4.mjs
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const MANIFEST_DIR = path.join(ROOT, "work", "flyers", "manifests");
const OUT_DIR = path.join(ROOT, "data", "exams", "flyers");

const PALETTE = [
  { id: "red", label: "Red", hex: "#ef4444" },
  { id: "blue", label: "Blue", hex: "#3b82f6" },
  { id: "green", label: "Green", hex: "#22c55e" },
  { id: "yellow", label: "Yellow", hex: "#eab308" },
  { id: "orange", label: "Orange", hex: "#f97316" },
  { id: "purple", label: "Purple", hex: "#a855f7" },
  { id: "pink", label: "Pink", hex: "#ec4899" },
  { id: "brown", label: "Brown", hex: "#a16207" },
  { id: "black", label: "Black", hex: "#18181b" },
  { id: "grey", label: "Grey", hex: "#71717a" },
];

const ABC_OPTIONS = [
  { id: "a", text: "A" },
  { id: "b", text: "B" },
  { id: "c", text: "C" },
];

const AH_OPTIONS = ["a", "b", "c", "d", "e", "f", "g", "h"].map((id) => ({
  id,
  text: id.toUpperCase(),
}));

const EXAMS = [
  // =========================================================================
  // FLYERS 4 - TEST 1
  // =========================================================================
  {
    id: "fl4-01",
    title: "Flyers 4 - Test 1",
    audioPath: "flyers/fl4-01/flyers4-1.m4a",
    lp1: [
      ["Sophia", "girl with a bandaged knee, jumping across the stream"],
      ["Oliver", "boy wearing a helmet, riding a bike"],
      ["Emma", "girl by the fire, holding a piece of wood"],
      ["Robert", "boy exploring a cave with a torch"],
      ["Katy", "girl with no shoes, playing a game on her tablet"],
    ],
    lp2: [
      ["Badger"],
      ["telephone", "the telephone"],
      ["24", "twenty-four"],
      ["Wednesday"],
      ["glue", "some glue"],
    ],
    lp3: {
      exampleUsed: ["h"],
      exampleSummary: "Example: comb → H",
      items: [
        ["letter", "d"],
        ["soap", "g"],
        ["scissors", "f"],
        ["bracelet", "a"],
        ["belt", "b"],
      ],
    },
    lp4: ["c", "b", "c", "a", "b"],
    lp5: [
      { kind: "color", color: "orange", note: "orange - glove on the seat" },
      { kind: "color", color: "red", note: "red - butterfly the boy's looking at" },
      { kind: "text", texts: ["FRANK"], note: "FRANK - on the largest drum on the floor" },
      { kind: "text", texts: ["SLEEP"], note: "SLEEP - on the poster above the bed" },
      { kind: "color", color: "purple", note: "purple - flag on the laptop screen" },
    ],
    rwp1: [
      ["yoghurt", "yogurt"],
      ["an astronaut", "astronaut"],
      ["a desert", "desert"],
      ["a gate", "gate"],
      ["an artist", "artist"],
      ["a fork", "fork"],
      ["a mechanic", "mechanic"],
      ["a waiter", "waiter"],
      ["a bridge", "bridge"],
      ["sugar"],
    ],
    rwp2: {
      exampleUsed: ["d"],
      exampleSummary: "Example: 0 → D",
      answers: ["g", "a", "e", "b", "f"],
    },
    rwp3: {
      blanks: [["traffic"], ["somewhere"], ["late"], ["worst"], ["surprise"]],
      q6Options: [
        "Grandma's new house",
        "Holly's long journey",
        "Dad's fast car",
      ],
      q6Answer: "b",
    },
    rwp4: [
      { opts: ["each", "another", "both"], ans: "a" },
      { opts: ["every", "any", "no"], ans: "b" },
      { opts: ["feel", "feels", "felt"], ans: "a" },
      { opts: ["which", "what", "where"], ans: "a" },
      { opts: ["many", "such", "most"], ans: "c" },
      { opts: ["during", "until", "through"], ans: "b" },
      { opts: ["long", "longer", "longest"], ans: "b" },
      { opts: ["These", "Them", "This"], ans: "a" },
      { opts: ["because", "so", "or"], ans: "b" },
      { opts: ["Soon", "When", "Perhaps"], ans: "b" },
    ],
    rwp5: [
      ["rucksacks"],
      ["train"],
      ["popular", "very popular"],
      ["on a tour"],
      ["woman"],
      ["grass"],
      ["secret room"],
    ],
    rwp6: [["me", "us"], ["pair"], ["on"], ["walk"], ["After"]],
    rwp7Sample:
      "Harry and Jane were playing with their cat in the garden when it ran up a tree. 'Please come down,' shouted Harry, but the cat stayed in the tree. 'I have an idea,' said Jane. 'Let's ask those fire fighters to help us.' They ran to the gate and waved at the fire fighters. 'Can you help us save our cat please?' asked Harry. One fire fighter climbed the tree and saved the cat. The children were smiling.",
  },

  // =========================================================================
  // FLYERS 4 - TEST 2
  // =========================================================================
  {
    id: "fl4-02",
    title: "Flyers 4 - Test 2",
    audioPath: "flyers/fl4-02/flyers4-2.m4a",
    lp1: [
      ["Michael", "man on the ladder, with a brush in his hand"],
      ["Helen", "woman putting paper into a big bag"],
      ["Sarah", "woman fixing the roof, wearing a helmet"],
      ["Betty", "woman next to the plants, watering them"],
      ["George", "man standing on a seat, fixing the light"],
    ],
    lp2: [
      ["car", "the car"],
      ["45", "about 45", "forty-five", "about forty-five"],
      ["Birthday"],
      ["lake", "a lake"],
      ["bracelet", "present", "a bracelet", "a present"],
    ],
    lp3: {
      exampleUsed: ["b"],
      exampleSummary: "Example: sports teacher → B",
      items: [
        ["maths teacher", "a"],
        ["art teacher", "e"],
        ["science teacher", "f"],
        ["geography teacher", "d"],
        ["history teacher", "g"],
      ],
    },
    lp4: ["c", "b", "a", "c", "a"],
    lp5: [
      { kind: "color", color: "green", note: "green - head of the alien with the cup of tea" },
      { kind: "text", texts: ["ROCKET"], note: "ROCKET - above 'stop' on the board" },
      { kind: "color", color: "red", note: "red - planet with holes in it" },
      { kind: "color", color: "purple", note: "purple - star on the right, with the friendly face" },
      { kind: "text", texts: ["RAINBOW"], note: "RAINBOW - on the side of the spaceship" },
    ],
    rwp1: [
      ["scissors"],
      ["glue"],
      ["a belt", "belt"],
      ["factories"],
      ["a timetable", "timetable"],
      ["a uniform", "uniform"],
      ["a theatre", "theatre"],
      ["a dictionary", "dictionary"],
      ["a stadium", "stadium"],
      ["a hotel", "hotel"],
    ],
    rwp2: {
      exampleUsed: ["b"],
      exampleSummary: "Example: 0 → B",
      answers: ["d", "a", "h", "f", "c"],
    },
    rwp3: {
      blanks: [["collect"], ["entrance"], ["torch"], ["furry"], ["hurried"]],
      q6Options: [
        "Harry and Mum get lost",
        "Lunch in a cave",
        "Bats and shells at the beach",
      ],
      q6Answer: "c",
    },
    rwp4: [
      { opts: ["large", "larger", "largest"], ans: "b" },
      { opts: ["so", "while", "after"], ans: "a" },
      { opts: ["ever", "instead", "also"], ans: "c" },
      { opts: ["later", "usually", "yet"], ans: "b" },
      { opts: ["before", "during", "since"], ans: "a" },
      { opts: ["far", "soon", "much"], ans: "b" },
      { opts: ["on", "in", "by"], ans: "a" },
      { opts: ["it", "us", "them"], ans: "c" },
      { opts: ["remembered", "remember", "remembers"], ans: "b" },
      { opts: ["being", "be", "been"], ans: "b" },
    ],
    rwp5: [
      ["insect"],
      ["butterfly"],
      ["paint", "special paint", "silver paint", "special silver paint"],
      ["forgot about the competition", "forgot about it"],
      ["excited", "very excited"],
      ["photographer"],
      [
        "pencils",
        "some pencils",
        "beautiful pencils",
        "some beautiful pencils",
        "first prize",
        "the first prize",
      ],
    ],
    rwp6: [["are", "were"], ["by"], ["a"], ["fell"], ["goal"]],
    rwp7Sample:
      "A family were walking up a hill in the countryside, and then they stopped for a picnic. The dad was bored. He found a stone and pushed it. Suddenly a hole opened in the ground, and the family saw treasure in it. They were excited.",
  },

  // =========================================================================
  // FLYERS 4 - TEST 3
  // =========================================================================
  {
    id: "fl4-03",
    title: "Flyers 4 - Test 3",
    audioPath: "flyers/fl4-03/flyers4-3.m4a",
    lp1: [
      ["Sophia", "girl ice skating, wearing a striped scarf"],
      ["George", "boy wearing blue gloves, making the body of a snowman"],
      ["Harry", "boy pulling a sledge, wearing furry boots"],
      ["Emma", "girl going fast downhill, sitting on a pink cushion"],
      ["Katy", "girl lying on the ground, wearing one ski"],
    ],
    lp2: [
      ["Wolves"],
      ["stadium", "the stadium"],
      [
        "sunglasses",
        "sun glasses",
        "really cool sunglasses",
        "really cool sun glasses",
      ],
      ["088619"],
      ["umbrella", "an umbrella"],
    ],
    lp3: {
      exampleUsed: ["a"],
      exampleSummary: "Example: balcony → A",
      items: [
        ["steps", "f"],
        ["cooker", "h"],
        ["gate", "c"],
        ["basement", "g"],
        ["swing", "b"],
      ],
    },
    lp4: ["c", "a", "b", "b", "c"],
    lp5: [
      { kind: "color", color: "purple", note: "purple - newspaper in the man's hands" },
      { kind: "text", texts: ["DEEP"], note: "DEEP - above 'water'" },
      { kind: "color", color: "green", note: "green - swan that's not being fed" },
      { kind: "color", color: "red", note: "red - bin by the man selling ice cream" },
      { kind: "text", texts: ["CENTRE"], note: "CENTRE - after 'city'" },
    ],
    rwp1: [
      ["a skyscraper", "skyscraper"],
      ["pyjamas"],
      ["gloves"],
      ["an airport", "airport"],
      ["cereal"],
      ["trainers"],
      ["a castle", "castle"],
      ["olives"],
      ["strawberries"],
      ["a restaurant", "restaurant"],
    ],
    rwp2: {
      exampleUsed: ["d"],
      exampleSummary: "Example: 0 → D",
      answers: ["c", "a", "g", "e", "b"],
    },
    rwp3: {
      blanks: [["explain"], ["summer"], ["lovely"], ["hope"], ["concert"]],
      q6Options: [
        "Emma gets some good news",
        "Emma's mum wins a competition",
        "Emma plays music at a festival",
      ],
      q6Answer: "a",
    },
    rwp4: [
      { opts: ["has", "does", "is"], ans: "c" },
      { opts: ["old", "older", "oldest"], ans: "c" },
      { opts: ["who", "which", "when"], ans: "b" },
      { opts: ["start", "starts", "started"], ans: "c" },
      { opts: ["already", "ago", "ever"], ans: "b" },
      { opts: ["each", "another", "such"], ans: "a" },
      { opts: ["If", "So", "Before"], ans: "c" },
      { opts: ["on", "under", "for"], ans: "a" },
      { opts: ["need", "could", "must"], ans: "a" },
      { opts: ["been", "being", "be"], ans: "c" },
    ],
    rwp5: [
      ["under the cushions", "under all the cushions"],
      ["William", "his friend", "his friend William"],
      ["in the garden", "outside in the garden"],
      ["ball", "tennis ball"],
      ["nest"],
      ["something silver"],
      ["flew away", "flew away again"],
    ],
    rwp6: [["about"], ["like"], ["was"], ["made"], ["a"]],
    rwp7Sample:
      "The family are going to go fishing. Mum and Dad are putting things on the boat. Now the family are leaving. But they have forgotten their dog! Dad starts the engine but the boy shouts and points at the dog. They get the dog and everyone is happy!",
  },
];

function loadPartImageMap(examId) {
  const manifestPath = path.join(MANIFEST_DIR, `${examId}.manifest.json`);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const byPart = new Map();
  for (const asset of manifest.assets) {
    if (asset.partId) {
      byPart.set(asset.partId, {
        imagePath: asset.objectKey,
        imageSize: { width: asset.width, height: asset.height },
      });
    }
  }
  return byPart;
}

function buildExam(spec) {
  const imgMap = loadPartImageMap(spec.id);
  const img = (partId) => imgMap.get(partId);

  const pinXs = [18, 34, 50, 66, 82];
  const zoneXs = [10, 27, 44, 61, 78];

  const lp1Img = img("l-p1");
  const lp2Img = img("l-p2");
  const lp3Img = img("l-p3");
  const lp4Img = img("l-p4");
  const lp5Img = img("l-p5");
  const rwp1Img = img("rw-p1");
  const rwp2Img = img("rw-p2");
  const rwp3Img = img("rw-p3");
  const rwp4Img = img("rw-p4");
  const rwp5Img = img("rw-p5");
  const rwp6Img = img("rw-p6");
  const rwp7Img = img("rw-p7");

  const lp1Answers = {};
  spec.lp1.forEach((_, idx) => {
    lp1Answers[`n${idx + 1}`] = `t${idx + 1}`;
  });

  return {
    id: spec.id,
    level: "flyers",
    status: "published",
    title: spec.title,
    durationMin: 65,
    audioPath: spec.audioPath,
    schemaVersion: 2,
    templateId: "flyers-2018",
    parts: [
      {
        id: "l-p1",
        title: "Listening - Part 1",
        instruction: "Listen and draw lines.",
        layout: "interactive_canvas",
        imagePath: lp1Img.imagePath,
        imageSize: lp1Img.imageSize,
        zoomable: true,
        questions: [
          {
            id: "l-p1-q1",
            number: 1,
            type: "image_pin_matching",
            prompt: "Match the 5 names to the people.",
            imagePath: lp1Img.imagePath,
            labels: spec.lp1.map(([name], idx) => ({
              id: `n${idx + 1}`,
              text: name,
            })),
            targets: spec.lp1.map(([name, desc], idx) => ({
              id: `t${idx + 1}`,
              x: pinXs[idx],
              y: 50,
              note: `${name} - ${desc}`,
            })),
            answers: lp1Answers,
          },
        ],
      },
      {
        id: "l-p2",
        title: "Listening - Part 2",
        instruction: "Listen and write.",
        layout: "split_media_left",
        imagePath: lp2Img.imagePath,
        imageSize: lp2Img.imageSize,
        zoomable: true,
        questions: spec.lp2.map((acceptedAnswers, idx) => ({
          id: `l-p2-q${idx + 1}`,
          number: idx + 1,
          type: "fill_blank",
          prompt: `Question ${idx + 1}`,
          acceptedAnswers,
        })),
      },
      {
        id: "l-p3",
        title: "Listening - Part 3",
        instruction: "Listen and write a letter in each box.",
        layout: "split_media_left",
        imagePath: lp3Img.imagePath,
        imageSize: lp3Img.imageSize,
        zoomable: true,
        exampleUsed: spec.lp3.exampleUsed,
        exampleSummary: spec.lp3.exampleSummary,
        questions: spec.lp3.items.map(([label, answer], idx) => ({
          id: `l-p3-q${idx + 1}`,
          number: idx + 1,
          type: "mcq",
          prompt: label,
          options: AH_OPTIONS,
          answer,
        })),
      },
      {
        id: "l-p4",
        title: "Listening - Part 4",
        instruction: "Listen and tick (✓) the box.",
        layout: "split_media_left",
        optionStyle: "abc_horizontal",
        imagePath: lp4Img.imagePath,
        imageSize: lp4Img.imageSize,
        zoomable: true,
        questions: spec.lp4.map((answer, idx) => ({
          id: `l-p4-q${idx + 1}`,
          number: idx + 1,
          type: "mcq",
          prompt: `Question ${idx + 1}`,
          options: ABC_OPTIONS,
          answer,
        })),
      },
      {
        id: "l-p5",
        title: "Listening - Part 5",
        instruction: "Listen and colour and write.",
        layout: "interactive_canvas",
        imagePath: lp5Img.imagePath,
        imageSize: lp5Img.imageSize,
        zoomable: true,
        questions: [
          {
            id: "l-p5-q1",
            number: 1,
            type: "image_color_drop",
            prompt: "Colour and write.",
            imagePath: lp5Img.imagePath,
            palette: PALETTE,
            zones: spec.lp5.map((z, idx) =>
              z.kind === "text"
                ? {
                    id: `z${idx + 1}`,
                    x: zoneXs[idx],
                    y: 45,
                    w: 12,
                    h: 12,
                    kind: "text",
                    acceptedTexts: z.texts,
                    note: z.note,
                  }
                : {
                    id: `z${idx + 1}`,
                    x: zoneXs[idx],
                    y: 45,
                    w: 12,
                    h: 12,
                    kind: "color",
                    acceptedColors: [z.color],
                    note: z.note,
                  },
            ),
          },
        ],
      },
      {
        id: "rw-p1",
        title: "Reading & Writing - Part 1",
        instruction: "Choose the correct words and write them on the lines.",
        layout: "split_media_left",
        imagePath: rwp1Img.imagePath,
        imageSize: rwp1Img.imageSize,
        zoomable: true,
        questions: spec.rwp1.map((acceptedAnswers, idx) => ({
          id: `rw-p1-q${idx + 1}`,
          number: idx + 1,
          type: "fill_blank",
          prompt: `Question ${idx + 1}`,
          acceptedAnswers,
        })),
      },
      {
        id: "rw-p2",
        title: "Reading & Writing - Part 2",
        instruction: "Read the conversation and choose the best answer. Write a letter (A–H) for each answer.",
        layout: "split_media_left",
        imagePath: rwp2Img.imagePath,
        imageSize: rwp2Img.imageSize,
        zoomable: true,
        exampleUsed: spec.rwp2.exampleUsed,
        exampleSummary: spec.rwp2.exampleSummary,
        questions: spec.rwp2.answers.map((answer, idx) => ({
          id: `rw-p2-q${idx + 1}`,
          number: idx + 1,
          type: "mcq",
          prompt: `Question ${idx + 1}`,
          options: AH_OPTIONS,
          answer,
        })),
      },
      {
        id: "rw-p3",
        title: "Reading & Writing - Part 3",
        instruction: "Read the story. Choose a word from the box.",
        layout: "split_media_left",
        imagePath: rwp3Img.imagePath,
        imageSize: rwp3Img.imageSize,
        zoomable: true,
        questions: [
          ...spec.rwp3.blanks.map((acceptedAnswers, idx) => ({
            id: `rw-p3-q${idx + 1}`,
            number: idx + 1,
            type: "fill_blank",
            prompt: `Question ${idx + 1}`,
            acceptedAnswers,
          })),
          {
            id: "rw-p3-q6",
            number: 6,
            type: "mcq",
            prompt: "Now choose the best name for the story.",
            options: spec.rwp3.q6Options.map((text, idx) => ({
              id: ["a", "b", "c"][idx],
              text,
            })),
            answer: spec.rwp3.q6Answer,
          },
        ],
      },
      {
        id: "rw-p4",
        title: "Reading & Writing - Part 4",
        instruction: "Read the text. Choose the right words.",
        layout: "split_media_left",
        optionStyle: "abc_horizontal",
        imagePath: rwp4Img.imagePath,
        imageSize: rwp4Img.imageSize,
        zoomable: true,
        questions: spec.rwp4.map((item, idx) => ({
          id: `rw-p4-q${idx + 1}`,
          number: idx + 1,
          type: "mcq",
          prompt: `Question ${idx + 1}`,
          options: item.opts.map((text, oIdx) => ({
            id: ["a", "b", "c"][oIdx],
            text,
          })),
          answer: item.ans,
        })),
      },
      {
        id: "rw-p5",
        title: "Reading & Writing - Part 5",
        instruction: "Look at the picture and read the story. Write some words to complete the sentences about the story. You can use 1, 2, 3 or 4 words.",
        layout: "split_media_left",
        imagePath: rwp5Img.imagePath,
        imageSize: rwp5Img.imageSize,
        zoomable: true,
        questions: spec.rwp5.map((acceptedAnswers, idx) => ({
          id: `rw-p5-q${idx + 1}`,
          number: idx + 1,
          type: "fill_blank",
          prompt: `Question ${idx + 1}`,
          acceptedAnswers,
        })),
      },
      {
        id: "rw-p6",
        title: "Reading & Writing - Part 6",
        instruction: "Read the diary and write the missing words. Write one word on each line.",
        layout: "split_media_left",
        imagePath: rwp6Img.imagePath,
        imageSize: rwp6Img.imageSize,
        zoomable: true,
        questions: spec.rwp6.map((acceptedAnswers, idx) => ({
          id: `rw-p6-q${idx + 1}`,
          number: idx + 1,
          type: "fill_blank",
          prompt: `Question ${idx + 1}`,
          acceptedAnswers,
        })),
      },
      {
        id: "rw-p7",
        title: "Reading & Writing - Part 7",
        instruction: "Look at the three pictures. Write about this story. Write 20 or more words.",
        layout: "split_media_left",
        imagePath: rwp7Img.imagePath,
        imageSize: rwp7Img.imageSize,
        zoomable: true,
        questions: [
          {
            id: "rw-p7-q1",
            number: 1,
            type: "fill_blank",
            prompt: "Look at the three pictures. Write about this story. Write 20 or more words.",
            sceneGroupId: "pic-1",
            acceptedAnswers: [],
            optionStyle: "long_form_writing",
            ui: {
              manualGrading: true,
              minWords: 20,
              sampleAnswer: spec.rwp7Sample,
            },
          },
        ],
      },
    ],
  };
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const spec of EXAMS) {
    const exam = buildExam(spec);
    const outPath = path.join(OUT_DIR, `${spec.id}.json`);
    fs.writeFileSync(outPath, JSON.stringify(exam, null, 2) + "\n", "utf8");
    console.log(
      `[compile] ${spec.id}: wrote ${path.relative(ROOT, outPath)} (${exam.parts.length} parts)`,
    );
  }
}

main();
