// Everything the Lime Water Lab says, written once, in English and Tamil. No model is called: the chapter works with no
// connection. Chemistry here is Class 7-8 level: lime water, carbon dioxide, a precipitate, and why we breathe out CO2.
import type { Quiz } from '@vigyan/shared';
import type { Lang } from '../lib/prefs';

export type L = { en: string; ta: string };
export const LIME_CHAPTER = 'chem-lime-water';

export const CHAPTER = {
  title: { en: 'The Lime Water Lab', ta: 'சுண்ணாம்பு நீர் ஆய்வகம்' } as L,
  chapter: { en: 'Chemical Reactions · Class 7-8', ta: 'வேதி வினைகள் · வகுப்பு 7-8' } as L,
  promise: { en: 'Make lime water, blow into it, and watch your own breath turn it milky, then clear. Your hands move the glassware in AR; your breath is the real input.', ta: 'சுண்ணாம்பு நீர் தயாரித்து, அதில் ஊதி, உங்கள் மூச்சு அதை பால் போல மாற்றுவதையும் மீண்டும் தெளிவாக்குவதையும் பாருங்கள். AR-இல் உங்கள் கைகள் கண்ணாடிக் கலன்களை நகர்த்தும்; உங்கள் மூச்சே உண்மையான உள்ளீடு.' } as L,
  virtual: { en: 'A virtual lab simulation: no chemicals are used. Your breath is real; the chemistry is a scaled model.', ta: 'மெய்நிகர் ஆய்வக உருவகம்: எந்த வேதிப்பொருளும் பயன்படுத்தப்படுவதில்லை. உங்கள் மூச்சு உண்மை; வேதியியல் ஒரு அளவிடப்பட்ட மாதிரி.' } as L,
};

export type StageId = 'learn' | 'predict' | 'prepare' | 'setup' | 'blow' | 'zoom' | 'cloud' | 'clear' | 'control' | 'explain' | 'quiz' | 'record';
export const STAGE_TEXT: Record<StageId, { title: L; detail: L; icon: string }> = {
  learn: { title: { en: 'Why does it turn milky?', ta: 'ஏன் பால் போல மாறுகிறது?' }, detail: { en: 'The idea and the two equations', ta: 'கருத்தும் இரண்டு சமன்பாடுகளும்' }, icon: 'bookOpen' },
  predict: { title: { en: 'Predict', ta: 'ஊகியுங்கள்' }, detail: { en: 'Breathe into it? Keep going?', ta: 'ஊதினால்? தொடர்ந்து ஊதினால்?' }, icon: 'question' },
  prepare: { title: { en: 'Make the lime water', ta: 'சுண்ணாம்பு நீர் தயாரிக்கவும்' }, detail: { en: 'Powder, beaker, stir, filter', ta: 'தூள், முகவை, கலக்கு, வடிகட்டு' }, icon: 'shapes' },
  setup: { title: { en: 'Set up the apparatus', ta: 'கருவிகளை அமைக்கவும்' }, detail: { en: 'Test tube in the rack, fix the straw', ta: 'சோதனைக் குழாய் தாங்கியில், குழாய் பொருத்து' }, icon: 'eye' },
  blow: { title: { en: 'Blow into it', ta: 'ஊதுங்கள்' }, detail: { en: 'Your breath is the real input', ta: 'உங்கள் மூச்சே உண்மையான உள்ளீடு' }, icon: 'mic' },
  zoom: { title: { en: 'Zoom into the molecules', ta: 'மூலக்கூறுகளுக்குள் பாருங்கள்' }, detail: { en: 'Ions snap into a crystal', ta: 'அயனிகள் படிகமாக இணைகின்றன' }, icon: 'spark' },
  cloud: { title: { en: 'Watch the cloud', ta: 'மேகத்தைப் பாருங்கள்' }, detail: { en: 'The milk builds, then peaks', ta: 'பால் உருவாகி உச்சத்தை அடைகிறது' }, icon: 'graph' },
  clear: { title: { en: 'Keep going: it clears', ta: 'தொடருங்கள்: தெளிவாகும்' }, detail: { en: 'Stage 2: it dissolves again', ta: 'நிலை 2: மீண்டும் கரைகிறது' }, icon: 'replay' },
  control: { title: { en: 'Control test', ta: 'கட்டுப்பாட்டுச் சோதனை' }, detail: { en: 'Vinegar + baking soda, breath, air', ta: 'வினிகர் + சமையல் சோடா, மூச்சு, காற்று' }, icon: 'bolt' },
  explain: { title: { en: 'Why? And breathing', ta: 'ஏன்? சுவாசமும்' }, detail: { en: 'Where does the CO₂ come from?', ta: 'CO₂ எங்கிருந்து வருகிறது?' }, icon: 'sound' },
  quiz: { title: { en: 'Quiz', ta: 'வினாடி வினா' }, detail: { en: 'Five questions', ta: 'ஐந்து கேள்விகள்' }, icon: 'check' },
  record: { title: { en: 'Lab record', ta: 'ஆய்வகப் பதிவு' }, detail: { en: 'A practical record, ready to hand in', ta: 'ஒப்படைக்கத் தயாரான பதிவு' }, icon: 'doc' },
};
export const STAGE_ORDER: StageId[] = ['learn', 'predict', 'prepare', 'setup', 'blow', 'zoom', 'cloud', 'clear', 'control', 'explain', 'quiz', 'record'];

export const LEARN = {
  concept: { en: 'Why does lime water turn milky?', ta: 'சுண்ணாம்பு நீர் ஏன் பால் போல மாறுகிறது?' } as L,
  summary: { en: 'Lime water is a clear solution of calcium hydroxide. Carbon dioxide reacts with it to make calcium carbonate, a white solid that does not dissolve, so the water turns milky. If you keep adding carbon dioxide, the milk dissolves again.', ta: 'சுண்ணாம்பு நீர் என்பது கால்சியம் ஹைட்ராக்சைடின் தெளிவான கரைசல். கார்பன் டை ஆக்சைடு அதனுடன் வினைபுரிந்து கால்சியம் கார்பனேட் என்ற கரையாத வெள்ளைத் திடப்பொருளை உருவாக்குகிறது; அதனால் நீர் பால் போல ஆகிறது. தொடர்ந்து கார்பன் டை ஆக்சைடு சேர்த்தால் பால் மீண்டும் கரைந்துவிடும்.' } as L,
  facts: [
    { en: 'Lime water is calcium hydroxide, Ca(OH)₂, dissolved in water. Only about 1.7 g dissolves in a litre (a textbook value at room temperature), so it is a weak solution.', ta: 'சுண்ணாம்பு நீர் என்பது நீரில் கரைந்த கால்சியம் ஹைட்ராக்சைடு, Ca(OH)₂. ஒரு லிட்டரில் சுமார் 1.7 கிராம் மட்டுமே கரையும் (அறை வெப்பநிலைக்கான பாடநூல் மதிப்பு).' },
    { en: 'The test for carbon dioxide: bubble the gas through lime water. If it turns milky, the gas is CO₂.', ta: 'கார்பன் டை ஆக்சைடுக்கான சோதனை: வாயுவை சுண்ணாம்பு நீரில் செலுத்துங்கள். பால் போல மாறினால் அது CO₂.' },
    { en: 'The air you breathe out has about 4% carbon dioxide. Ordinary air has about 0.04%, a hundred times less.', ta: 'நீங்கள் வெளிவிடும் காற்றில் சுமார் 4% கார்பன் டை ஆக்சைடு உள்ளது. சாதாரண காற்றில் சுமார் 0.04%, அதாவது நூறு மடங்கு குறைவு.' },
    { en: 'A precipitate is a solid that forms inside a liquid when two substances react.', ta: 'வீழ்படிவு என்பது இரு பொருட்கள் வினைபுரியும்போது திரவத்தினுள் உருவாகும் திடப்பொருள்.' },
  ] as L[],
};

export const PREDICT = [
  { id: 'first', question: { en: 'You blow your breath gently into clear lime water through a straw. What will you see?', ta: 'தெளிவான சுண்ணாம்பு நீரில் ஒரு குழாய் வழியாக மெதுவாக ஊதுகிறீர்கள். என்ன காண்பீர்கள்?' } as L,
    options: [{ en: 'Nothing changes', ta: 'எதுவும் மாறாது' }, { en: 'It turns milky white', ta: 'பால் போல வெள்ளையாகும்' }, { en: 'It turns blue', ta: 'நீலமாகும்' }] as L[], right: 1,
    why: { en: 'Your breath has carbon dioxide, which makes white calcium carbonate.', ta: 'உங்கள் மூச்சில் கார்பன் டை ஆக்சைடு உள்ளது; அது வெள்ளை கால்சியம் கார்பனேட்டை உருவாக்கும்.' } as L },
  { id: 'second', question: { en: 'Now you keep blowing for a long time. What happens to the milk?', ta: 'இப்போது நீண்ட நேரம் தொடர்ந்து ஊதுகிறீர்கள். பாலுக்கு என்ன ஆகும்?' } as L,
    options: [{ en: 'It stays milky for ever', ta: 'எப்போதும் பாலாகவே இருக்கும்' }, { en: 'It turns clear again', ta: 'மீண்டும் தெளிவாகும்' }, { en: 'It turns red', ta: 'சிவப்பாகும்' }] as L[], right: 1,
    why: { en: 'More carbon dioxide turns the milk into calcium hydrogencarbonate, which dissolves.', ta: 'மேலும் கார்பன் டை ஆக்சைடு பாலை கரையக்கூடிய கால்சியம் ஹைட்ரஜன்கார்பனேட்டாக மாற்றும்.' } as L },
];

export type PrepareId = 'powder' | 'stir' | 'filter' | 'done';
export const PREPARE: Record<PrepareId, L> = {
  powder: { en: 'Pick up a spatula of calcium hydroxide powder, Ca(OH)₂, and drop it into the beaker of water. Pinch the spatula to grab it.', ta: 'கால்சியம் ஹைட்ராக்சைடு தூளை, Ca(OH)₂, ஒரு கரண்டியில் எடுத்து முகவை நீரில் போடுங்கள். கரண்டியை பிடிக்கச் சிட்டிகையிடுங்கள்.' },
  stir: { en: 'Stir with the glass rod: draw circles with your finger. The water goes cloudy because most of the powder does not dissolve.', ta: 'கண்ணாடிக் கம்பியால் கலக்குங்கள்: விரலால் வட்டம் வரையுங்கள். பெரும்பாலான தூள் கரையாததால் நீர் கலங்கலாகும்.' },
  filter: { en: 'Put the funnel on the flask and pour the cloudy mixture through the filter paper. Tip the beaker by turning your wrist.', ta: 'புனலை குடுவையின் மேல் வைத்து, கலங்கலான கலவையை வடிதாளில் ஊற்றுங்கள். மணிக்கட்டைத் திருப்பி முகவையைச் சாய்க்கவும்.' },
  done: { en: 'It drips through clear. That clear liquid is lime water. The white powder stays on the paper.', ta: 'தெளிவாக வடிகிறது. அந்தத் தெளிவான திரவமே சுண்ணாம்பு நீர். வெள்ளைத் தூள் தாளிலேயே தங்கும்.' },
};
export const SETUP = {
  tube: { en: 'Lift the test tube of lime water and put it in the rack.', ta: 'சுண்ணாம்பு நீர் உள்ள சோதனைக் குழாயை எடுத்து தாங்கியில் வையுங்கள்.' } as L,
  straw: { en: 'Pick up the straw and fix it into the test tube, with its end under the water.', ta: 'குழாயை எடுத்து சோதனைக் குழாயில் பொருத்துங்கள்; அதன் முனை நீருக்குள் இருக்கட்டும்.' } as L,
  ready: { en: 'Ready. Next you will blow through the straw.', ta: 'தயார். அடுத்து குழாய் வழியாக ஊதுவீர்கள்.' } as L,
};
export const BLOW = {
  quiet: { en: 'Stay quiet for two seconds so I can hear the room…', ta: 'அறையின் ஒலியைக் கேட்க இரண்டு விநாடிகள் அமைதியாக இருங்கள்…' } as L,
  start: { en: 'Blow gently across the bottom microphone of your phone. Your breath pushes bubbles down the straw.', ta: 'தொலைபேசியின் கீழ்ப்பக்க மைக்கின் குறுக்கே மெதுவாக ஊதுங்கள். உங்கள் மூச்சு குமிழ்களை குழாய் வழியாகத் தள்ளும்.' } as L,
  building: { en: 'Bubbles are reaching the lime water. Look: a white cloud is forming!', ta: 'குமிழ்கள் சுண்ணாம்பு நீரை அடைகின்றன. பாருங்கள்: வெள்ளை மேகம் உருவாகிறது!' } as L,
  peak: { en: 'Fully milky: all the lime has reacted. Do not stop. Keep blowing!', ta: 'முழுவதும் பால் போல: சுண்ணாம்பு முழுவதும் வினைபுரிந்துவிட்டது. நிறுத்தாதீர்கள். தொடர்ந்து ஊதுங்கள்!' } as L,
  clearing: { en: 'The milk is dissolving: calcium hydrogencarbonate is forming.', ta: 'பால் கரைகிறது: கால்சியம் ஹைட்ரஜன்கார்பனேட் உருவாகிறது.' } as L,
  cleared: { en: 'Clear again! Stage two is complete.', ta: 'மீண்டும் தெளிவு! இரண்டாம் நிலை முடிந்தது.' } as L,
  nomic: { en: 'I cannot hear the microphone. Allow it, or use Demo breath.', ta: 'மைக் கேட்கவில்லை. அனுமதியுங்கள், அல்லது டெமோ மூச்சைப் பயன்படுத்துங்கள்.' } as L,
};
export const ZOOM = {
  intro: { en: 'We are shrinking into the test tube. Watch the ions: Ca²⁺ and OH⁻ from the lime, and CO₂ molecules from your breath.', ta: 'சோதனைக் குழாய்க்குள் சிறிதாகிச் செல்கிறோம். அயனிகளைப் பாருங்கள்: சுண்ணாம்பிலிருந்து Ca²⁺, OH⁻; உங்கள் மூச்சிலிருந்து CO₂ மூலக்கூறுகள்.' } as L,
  lattice: { en: 'The pieces snap together into a CaCO₃ crystal. Millions of tiny crystals make the white cloud.', ta: 'துண்டுகள் இணைந்து CaCO₃ படிகமாகின்றன. கோடிக்கணக்கான சிறு படிகங்கள் வெள்ளை மேகத்தை உருவாக்குகின்றன.' } as L,
  note: { en: 'Not to scale; the ions are drawn large so you can see them.', ta: 'அளவுப்படி அல்ல; பார்க்க வசதியாக அயனிகள் பெரிதாக வரையப்பட்டுள்ளன.' } as L,
};
export const CONTROL = {
  intro: { en: 'A fair test: make CO₂ without breathing. Pour vinegar onto baking soda in the flask; the gas goes by the tube into a second tube of lime water.', ta: 'நியாயமான சோதனை: மூச்சு இல்லாமல் CO₂ உருவாக்குங்கள். குடுவையில் உள்ள சமையல் சோடாவின் மேல் வினிகரை ஊற்றுங்கள்; வாயு குழாய் வழியாக இரண்டாவது சுண்ணாம்பு நீர் குழாயில் செல்லும்.' } as L,
  pour: { en: 'Tip the vinegar bottle over the flask. The fizz is carbon dioxide.', ta: 'வினிகர் புட்டியை குடுவையின் மேல் சாய்யுங்கள். நுரைப்பது கார்பன் டை ஆக்சைடு.' } as L,
  gas: { en: 'The gas travels along the tube into the lime water. Watch it turn milky just like your breath did.', ta: 'வாயு குழாய் வழியாக சுண்ணாம்பு நீரில் செல்கிறது. உங்கள் மூச்சைப் போலவே பால் போல மாறுவதைப் பாருங்கள்.' } as L,
  air: { en: 'The third tube has only plain air. It would take about a hundred times longer. Press the time-lapse to see.', ta: 'மூன்றாவது குழாயில் சாதாரண காற்று மட்டுமே. அது சுமார் நூறு மடங்கு அதிக நேரம் எடுக்கும். காண கால இடைவெளி பொத்தானை அழுத்துங்கள்.' } as L,
};
export const EXPLAIN = {
  title: { en: 'What your experiment shows', ta: 'உங்கள் சோதனை காட்டுவது' } as L,
  paras: [
    { en: 'Your breath, the fizz from vinegar and baking soda, and plain air all contain carbon dioxide, but in very different amounts. The more CO₂, the faster the lime water turns milky. That is why exhaled breath works quickly and plain air hardly changes it.', ta: 'உங்கள் மூச்சு, வினிகர்-சமையல் சோடா நுரை, சாதாரண காற்று ஆகிய எல்லாவற்றிலும் கார்பன் டை ஆக்சைடு உள்ளது, ஆனால் மிகவும் வேறுபட்ட அளவில். CO₂ அதிகமாக இருந்தால் சுண்ணாம்பு நீர் விரைவாக பால் போல மாறும். அதனால்தான் வெளிவிடும் மூச்சு விரைவாகவும் சாதாரண காற்று மிகக் குறைவாகவும் மாற்றுகிறது.' },
    { en: 'Why is there CO₂ in your breath? Every cell in your body releases energy from food by respiration: glucose + oxygen → carbon dioxide + water + energy. The blood carries the CO₂ to your lungs and you breathe it out.', ta: 'உங்கள் மூச்சில் CO₂ ஏன் இருக்கிறது? உடலின் ஒவ்வொரு செல்லும் சுவாசத்தின் மூலம் உணவிலிருந்து ஆற்றலை வெளியிடுகிறது: குளுக்கோஸ் + ஆக்ஸிஜன் → கார்பன் டை ஆக்சைடு + நீர் + ஆற்றல். இரத்தம் CO₂-ஐ நுரையீரலுக்குக் கொண்டுசெல்கிறது; நீங்கள் அதை வெளிவிடுகிறீர்கள்.' },
    { en: 'The second stage is why lime water is only a good test for a little CO₂: with a lot, the milk clears again. Stop blowing when it first turns milky if you want to show the test.', ta: 'இரண்டாம் நிலையால்தான் சுண்ணாம்பு நீர் சிறிதளவு CO₂-க்கே நல்ல சோதனை: அதிகமாக இருந்தால் பால் மீண்டும் தெளிவாகும். சோதனையைக் காட்ட விரும்பினால் முதலில் பால் போல மாறியவுடன் ஊதுவதை நிறுத்துங்கள்.' },
  ] as L[],
};

type Q = { q: L; options: L[]; answer: number; why: L };
const QUESTIONS: Q[] = [
  { q: { en: 'Which gas turns lime water milky?', ta: 'எந்த வாயு சுண்ணாம்பு நீரை பால் போல மாற்றும்?' }, options: [{ en: 'Oxygen', ta: 'ஆக்ஸிஜன்' }, { en: 'Carbon dioxide', ta: 'கார்பன் டை ஆக்சைடு' }, { en: 'Nitrogen', ta: 'நைட்ரஜன்' }], answer: 1, why: { en: 'Carbon dioxide reacts with calcium hydroxide to make white calcium carbonate.', ta: 'கார்பன் டை ஆக்சைடு கால்சியம் ஹைட்ராக்சைடுடன் வினைபுரிந்து வெள்ளை கால்சியம் கார்பனேட்டை உருவாக்கும்.' } },
  { q: { en: 'What is the white solid that makes the water milky?', ta: 'நீரை பால் போல மாற்றும் வெள்ளைத் திடப்பொருள் எது?' }, options: [{ en: 'Calcium carbonate', ta: 'கால்சியம் கார்பனேட்' }, { en: 'Calcium hydroxide', ta: 'கால்சியம் ஹைட்ராக்சைடு' }, { en: 'Sugar', ta: 'சர்க்கரை' }], answer: 0, why: { en: 'CO₂ + Ca(OH)₂ → CaCO₃ + H₂O. CaCO₃ does not dissolve, so it floats as a cloud.', ta: 'CO₂ + Ca(OH)₂ → CaCO₃ + H₂O. CaCO₃ கரையாது, அதனால் மேகமாக மிதக்கும்.' } },
  { q: { en: 'You keep blowing for a long time. The milk…', ta: 'நீண்ட நேரம் ஊதுகிறீர்கள். பால்…' }, options: [{ en: 'turns clear again', ta: 'மீண்டும் தெளிவாகும்' }, { en: 'gets thicker for ever', ta: 'எப்போதும் கெட்டியாகும்' }, { en: 'turns blue', ta: 'நீலமாகும்' }], answer: 0, why: { en: 'CaCO₃ + CO₂ + H₂O → Ca(HCO₃)₂, which dissolves.', ta: 'CaCO₃ + CO₂ + H₂O → Ca(HCO₃)₂, அது கரையும்.' } },
  { q: { en: 'Why does plain air hardly change lime water?', ta: 'சாதாரண காற்று சுண்ணாம்பு நீரை ஏன் மிகக் குறைவாகவே மாற்றுகிறது?' }, options: [{ en: 'It has only about 0.04% CO₂', ta: 'அதில் சுமார் 0.04% CO₂ மட்டுமே' }, { en: 'It has no gases', ta: 'அதில் வாயுக்கள் இல்லை' }, { en: 'Lime water hates air', ta: 'சுண்ணாம்பு நீர் காற்றை விரும்பாது' }], answer: 0, why: { en: 'Breath has about 4% CO₂, a hundred times more.', ta: 'மூச்சில் சுமார் 4% CO₂, நூறு மடங்கு அதிகம்.' } },
  { q: { en: 'Why is there more CO₂ in the air you breathe out?', ta: 'வெளிவிடும் காற்றில் CO₂ ஏன் அதிகம்?' }, options: [{ en: 'Cells make it when they release energy from food', ta: 'செல்கள் உணவிலிருந்து ஆற்றல் வெளியிடும்போது அதை உருவாக்குகின்றன' }, { en: 'The nose makes it', ta: 'மூக்கு அதை உருவாக்குகிறது' }, { en: 'We drink it', ta: 'நாம் அதைக் குடிக்கிறோம்' }], answer: 0, why: { en: 'Respiration: glucose + oxygen → carbon dioxide + water + energy.', ta: 'சுவாசம்: குளுக்கோஸ் + ஆக்ஸிஜன் → கார்பன் டை ஆக்சைடு + நீர் + ஆற்றல்.' } },
];
export const limeQuiz = (lang: Lang): Quiz => ({ questions: QUESTIONS.map((x) => ({ q: x.q[lang], options: x.options.map((o) => o[lang]), answer: x.answer, why: x.why[lang] })), language: lang, createdAt: new Date(0).toISOString(), model: 'built-in' });

export const UI = {
  learnBtn: { en: 'Continue the chapter', ta: 'அத்தியாயத்தைத் தொடருங்கள்' } as L,
  start: { en: 'Start', ta: 'தொடங்கு' } as L, cont: { en: 'Continue', ta: 'தொடர்' } as L,
  skip: { en: 'Do it for me', ta: 'எனக்காகச் செய்' } as L, demo: { en: 'Demo hands', ta: 'டெமோ கைகள்' } as L, touch: { en: 'Touch mode', ta: 'தொடு முறை' } as L,
  demoBreath: { en: 'Demo breath', ta: 'டெமோ மூச்சு' } as L, next: { en: 'Next', ta: 'அடுத்து' } as L, back: { en: 'Back', ta: 'பின்' } as L,
  preparing: { en: 'Preparing the lab…', ta: 'ஆய்வகம் தயாராகிறது…' } as L, basic: { en: 'Basic lab (offline): the full models need one download.', ta: 'அடிப்படை ஆய்வகம் (இணைப்பின்றி): முழு மாதிரிகளுக்கு ஒரு பதிவிறக்கம் தேவை.' } as L,
  overlay: { en: 'Overlay AR with orientation tracking (not plane-tracked). Tap to place the bench.', ta: 'திசை கண்காணிப்புடன் கூடிய மேலடுக்கு AR (தளம் கண்காணிப்பு அல்ல). மேசையை வைக்க தட்டுங்கள்.' } as L,
};
