/** The spoken text of the master, in seconds. The subtitles are made from it: `node build/motion/subtitles.mjs`. */
export interface Line {
  from: number;
  to: number;
  text: string;
}
export const NARRATION: readonly Line[] = [
  { from: 1.6, to: 2.9, text: "One frame." },
  {
    from: 3.1,
    to: 5.8,
    text: "Sixteen point six seven milliseconds.\nThat can be the whole difference.",
  },
  { from: 6.6, to: 9.4, text: "An input history shows what you pressed." },
  { from: 9.6, to: 11.8, text: "Execution Lab shows what went wrong." },
  {
    from: 12.3,
    to: 14.8,
    text: "Korean backdash.\nMove back without stopping.",
  },
  {
    from: 15.2,
    to: 18.8,
    text: "Don't wait for the backdash to end.\nCancel it, and go again.",
  },
  {
    from: 20.2,
    to: 23.2,
    text: "Your ring finger presses A, and keeps it held.",
  },
  {
    from: 23.4,
    to: 26.4,
    text: "Your middle finger taps S.\nYour index finger taps D.",
  },
  { from: 29.2, to: 32.0, text: "Seven steps, one at a time." },
  {
    from: 35.8,
    to: 40.4,
    text: "Then the same rhythm, faster and faster,\nuntil it runs without a stop.",
  },
  { from: 43.0, to: 44.6, text: "When it breaks, you see why." },
  { from: 44.8, to: 46.8, text: "Keys that overlap." },
  { from: 48.4, to: 50.6, text: "A key let go too soon." },
  { from: 52.4, to: 54.6, text: "A cancel eight frames too late." },
  { from: 55.2, to: 57.0, text: "Electric Wind God Fist." },
  {
    from: 63.2,
    to: 66.0,
    text: "The punch came two frames late.\nThirty-three milliseconds.",
  },
  {
    from: 66.2,
    to: 69.2,
    text: "Press both on the same frame,\nand it is electric.",
  },
  { from: 70.2, to: 71.6, text: "Wavedash." },
  {
    from: 74.4,
    to: 77.4,
    text: "No overlap, no diagonal.\nHold down, then add forward.",
  },
  { from: 78.2, to: 81.2, text: "Learn the rhythm slowly. Then speed it up." },
  {
    from: 86.3,
    to: 90.8,
    text: "Put your replay next to the correct inputs,\nand step through it frame by frame.",
  },
  { from: 96.3, to: 98.8, text: "Read the notation on your own keys." },
  {
    from: 101.2,
    to: 105.6,
    text: "Play on a keyboard, a pad,\nan arcade stick or a leverless box.",
  },
  {
    from: 110.2,
    to: 114.0,
    text: "Train both sides, with your own keys\nand your own goals.",
  },
  {
    from: 116.8,
    to: 119.6,
    text: "Tekken Execution Lab.\nSee the frame you missed.",
  },
];
