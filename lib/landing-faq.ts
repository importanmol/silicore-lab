export interface FaqItem {
  question: string;
  answer: string;
}

export const LANDING_FAQ_ITEMS: FaqItem[] = [
  {
    question: 'What is Silicore Lab?',
    answer:
      'Silicore Lab is an online digital electronics lab simulator with a 3D virtual breadboard. You wire logic-gate ICs, switches and LEDs in the browser and check the result against a truth table.',
  },
  {
    question: 'Can I turn a Boolean equation into a truth table and a circuit?',
    answer:
      'Yes. Type an equation such as A + B or (A·B)′ with the symbol keypad, and the lab builds the truth table with a column for every gate, then places the ICs and wires on the breadboard step by step.',
  },
  {
    question: 'Which ICs and logic gates can I use?',
    answer:
      'The parts library includes the 7400-series gates used in lab manuals: 7400 NAND, 7402 NOR, 7404 NOT, 7408 AND, 7432 OR, 7486 XOR, 74266 XNOR, plus 7410, 7411 and 7420, with flip-flops, counters, shift registers and more in the component library.',
  },
  {
    question: 'Is it free? Do I need an account?',
    answer:
      'You can open the lab and start wiring straight away. The AI Hindi guide uses your own Gemini API key from Settings, so you stay in control of usage and cost.',
  },
  {
    question: 'Where is my work saved?',
    answer:
      'In your own browser (IndexedDB). Closing the tab or coming back tomorrow keeps your circuit, switches and settings. Use Export backup before clearing browser data or switching devices.',
  },
  {
    question: 'Where does my API key go?',
    answer:
      'It stays on your device and is sent only to Google when you ask the AI for something. Without a key the lab, equation box, truth table and template guide still work.',
  },
  {
    question: 'The Hindi voice is silent. What now?',
    answer:
      'Voices come from your device. Chrome on Android and iPhone usually have a Hindi voice. On a computer you may need to install one in your system language settings. The step text is always shown on screen.',
  },
  {
    question: 'Does it run on my phone?',
    answer:
      'Yes, on recent phones with WebGL. Older phones may feel slow, so use the Low quality switch in the lab. A laptop gives the smoothest experience.',
  },
];
