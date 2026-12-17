// The library: every subject a school student studies, as shelves, and their chapters, as books. For Round 1 one
// chapter is fully built (Physics → Simple Pendulum); every other chapter is on the shelf and says "coming soon".
// Chapter names follow the NCERT/CBSE classes 6-10 science and maths syllabus.

export type Chapter = {
  id: string;
  title: string;
  /** what the experiment at home will be */
  practical: string;
  /** the phone sensor it uses */
  sensor: 'motion' | 'microphone' | 'camera' | 'magnetometer' | 'light' | 'touch';
  active?: boolean;
};
export type Subject = {
  id: string;
  name: string;
  tamil: string;
  /** the shelf's colour, and the books' palette */
  color: string;
  books: string[];
  icon: string;
  spotlight?: boolean;
  chapters: Chapter[];
};

export const PENDULUM_CHAPTER = 'simple-pendulum';
export const LIME_CHAPTER = 'chem-lime-water';
/** Where a chapter's screen lives. */
export const chapterPath = (id: string) => `/chapter/${id}`;

export const SUBJECTS: Subject[] = [
  {
    id: 'physics', name: 'Physics', tamil: 'இயற்பியல்', color: '#3fb950', icon: 'bolt', spotlight: true,
    books: ['#2ea043', '#3fb950', '#1f6f3a', '#56d364', '#238636', '#7ee787'],
    chapters: [
      { id: PENDULUM_CHAPTER, title: 'Motion and Time: The Simple Pendulum', practical: 'Swing your phone on a string and discover T = 2π√(L/g)', sensor: 'motion', active: true },
      { id: 'force', title: 'Force and Laws of Motion', practical: 'Measure acceleration as you push the phone', sensor: 'motion' },
      { id: 'gravitation', title: 'Gravitation', practical: 'Drop-time of a falling phone pouch', sensor: 'motion' },
      { id: 'sound', title: 'Sound', practical: 'Speed of sound from a clap and its echo', sensor: 'microphone' },
      { id: 'light', title: 'Light: Reflection and Refraction', practical: 'Find a lens\'s focal length with the camera', sensor: 'camera' },
      { id: 'electricity', title: 'Electricity', practical: 'Ohm\'s law with a battery and a bulb', sensor: 'camera' },
      { id: 'magnetism', title: 'Magnetic Effects of Current', practical: 'Map the field around a magnet', sensor: 'magnetometer' },
      { id: 'work-energy', title: 'Work and Energy', practical: 'Energy of a rolling ball', sensor: 'camera' },
    ],
  },
  {
    id: 'chemistry', name: 'Chemistry', tamil: 'வேதியியல்', color: '#58a6ff', icon: 'shapes',
    books: ['#1f6feb', '#388bfd', '#58a6ff', '#1158c7', '#79c0ff'],
    chapters: [
      { id: LIME_CHAPTER, title: 'Chemical Reactions: The Lime Water Lab', practical: 'Blow into virtual lime water: it turns milky, then clears', sensor: 'microphone', active: true },
      { id: 'matter', title: 'Matter in Our Surroundings', practical: 'Time how fast ice melts', sensor: 'camera' },
      { id: 'acids', title: 'Acids, Bases and Salts', practical: 'Read a turmeric indicator\'s colour', sensor: 'camera' },
      { id: 'reactions', title: 'Chemical Reactions and Equations', practical: 'Track gas bubbles with the camera', sensor: 'camera' },
      { id: 'metals', title: 'Metals and Non-metals', practical: 'Test what conducts', sensor: 'camera' },
      { id: 'carbon', title: 'Carbon and its Compounds', practical: 'Soap and hard water', sensor: 'camera' },
    ],
  },
  {
    id: 'biology', name: 'Biology', tamil: 'உயிரியல்', color: '#f778ba', icon: 'heart',
    books: ['#db61a2', '#f778ba', '#bf4b8a', '#ff9bce', '#ae3b7a'],
    chapters: [
      { id: 'cell', title: 'The Fundamental Unit of Life', practical: 'Look at onion cells with the camera', sensor: 'camera' },
      { id: 'life-processes', title: 'Life Processes', practical: 'Count your breaths and heartbeat', sensor: 'motion' },
      { id: 'control', title: 'Control and Coordination', practical: 'Measure your reaction time', sensor: 'touch' },
      { id: 'heredity', title: 'Heredity', practical: 'Survey traits in your family', sensor: 'touch' },
      { id: 'environment', title: 'Our Environment', practical: 'Log light and sound around your home', sensor: 'light' },
    ],
  },
  {
    id: 'maths', name: 'Mathematics', tamil: 'கணிதம்', color: '#d2a8ff', icon: 'grid',
    books: ['#a371f7', '#d2a8ff', '#8957e5', '#bc8cff', '#6e40c9'],
    chapters: [
      { id: 'number-systems', title: 'Number Systems', practical: 'Measure π with a plate and a string', sensor: 'touch' },
      { id: 'triangles', title: 'Triangles', practical: 'Heights of buildings by similar triangles', sensor: 'camera' },
      { id: 'trigonometry', title: 'Introduction to Trigonometry', practical: 'Measure angles of elevation with the phone', sensor: 'motion' },
      { id: 'statistics', title: 'Statistics', practical: 'Collect and plot your own data', sensor: 'touch' },
      { id: 'probability', title: 'Probability', practical: 'Flip coins and watch the law of large numbers', sensor: 'touch' },
    ],
  },
  {
    id: 'social', name: 'Social Science', tamil: 'சமூக அறிவியல்', color: '#ffa657', icon: 'globe',
    books: ['#f0883e', '#ffa657', '#d4702a', '#ffc387', '#bd561d'],
    chapters: [
      { id: 'resources', title: 'Resources and Development', practical: 'Map the resources around your street', sensor: 'camera' },
      { id: 'water', title: 'Water Resources', practical: 'Measure a tap\'s flow rate', sensor: 'touch' },
      { id: 'climate', title: 'Climate', practical: 'Track sunlight through the day', sensor: 'light' },
      { id: 'nationalism', title: 'Nationalism in India', practical: 'A timeline you build', sensor: 'touch' },
    ],
  },
  {
    id: 'english', name: 'English', tamil: 'ஆங்கிலம்', color: '#e3b341', icon: 'bookOpen',
    books: ['#d29922', '#e3b341', '#bb8009', '#f2cc60', '#9e6a03'],
    chapters: [
      { id: 'reading', title: 'Reading: Beehive / First Flight', practical: 'Read aloud and get feedback', sensor: 'microphone' },
      { id: 'grammar', title: 'Grammar', practical: 'Sentence puzzles', sensor: 'touch' },
      { id: 'writing', title: 'Writing Skills', practical: 'Letters and notices, checked', sensor: 'touch' },
    ],
  },
];

export const subjectById = (id: string) => SUBJECTS.find((s) => s.id === id);
export const SENSOR_NAMES: Record<Chapter['sensor'], string> = { motion: 'Motion sensor', microphone: 'Microphone', camera: 'Camera', magnetometer: 'Compass', light: 'Light sensor', touch: 'Touch' };
