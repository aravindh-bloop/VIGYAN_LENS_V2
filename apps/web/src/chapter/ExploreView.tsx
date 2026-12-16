// The Pendulum Explorer: seven short, hands-on ideas about the pendulum, each with a live simulation the student can
// drag and change, the idea in a sentence or two (English or Tamil), and something to try.
//   parts · weight · swing size · length · gravity · energy · in real life
import { useEffect, useRef, useState } from 'react';
import { PendulumSim, periodOf, type SimPendulum } from './PendulumSim';
import { Icon } from '../components/Icon';
import { navigate } from '../lib/nav';
import { getLanguage, setLanguage, type Lang } from '../lib/prefs';
import { speak, stopSpeaking } from '../lib/speech';
import { tap } from '../lib/haptics';
import { useLab } from '../lib/lab';
import { chapterLessonId } from '../lib/chapter';
import { PENDULUM_CHAPTER } from '../lib/catalog';

type TabId = 'parts' | 'weight' | 'swing' | 'length' | 'gravity' | 'energy' | 'life';
type Text = { title: string; idea: string; fact: string; tryIt: string };
const T: Record<TabId, Record<Lang, Text>> = {
  parts: {
    en: { title: 'The parts', idea: 'A pendulum is a weight (the bob) hanging on a string from a fixed point (the pivot). Pulled aside and let go, it swings to and fro about its mean position.', fact: 'One oscillation is a full swing there and back. The time for one oscillation is the time period T (seconds). The number of oscillations in one second is the frequency f = 1/T (hertz). How far it swings from the middle is the amplitude.', tryIt: 'Drag the ball to one side and let go. Count: one, there… and back.' },
    ta: { title: 'பகுதிகள்', idea: 'ஊசல் என்பது ஒரு நிலையான புள்ளியிலிருந்து (தொங்கு புள்ளி) நூலில் தொங்கும் எடை (குண்டு). பக்கமாக இழுத்து விட்டால், அது தன் நடுநிலையைச் சுற்றி முன்னும் பின்னும் ஆடும்.', fact: 'ஒரு அலைவு என்பது ஒரு முழு ஆட்டம், போய் திரும்புவது. ஒரு அலைவுக்கான நேரம் அலைவு நேரம் T (வினாடி). ஒரு வினாடியில் உள்ள அலைவுகள் அதிர்வெண் f = 1/T (ஹெர்ட்ஸ்). நடுவிலிருந்து எவ்வளவு தூரம் ஆடுகிறது என்பது வீச்சு.', tryIt: 'பந்தை ஒரு பக்கம் இழுத்து விடுங்கள். எண்ணுங்கள்: ஒன்று, போய்… திரும்பி.' },
  },
  weight: {
    en: { title: 'Does weight matter?', idea: 'No! A heavy bob and a light bob on the same length of string swing in exactly the same time.', fact: 'Gravity pulls a heavier bob harder, but a heavier bob is also harder to speed up, by exactly the same amount. The two cancel, so the mass m drops out of T = 2π√(L/g).', tryIt: 'Pick the weights and drag one ball. All four stay perfectly together.' },
    ta: { title: 'எடை முக்கியமா?', idea: 'இல்லை! ஒரே நீள நூலில் கனமான குண்டும் லேசான குண்டும் சரியாக ஒரே நேரத்தில் ஆடும்.', fact: 'புவியீர்ப்பு கனமான குண்டை அதிகமாக இழுக்கிறது, ஆனால் கனமான குண்டை வேகப்படுத்துவதும் அதே அளவு கடினம். இரண்டும் சமன் செய்வதால், T = 2π√(L/g)-இல் நிறை m இல்லை.', tryIt: 'எடைகளைத் தேர்ந்தெடுத்து ஒரு பந்தை இழுங்கள். நான்கும் சேர்ந்தே ஆடும்.' },
  },
  swing: {
    en: { title: 'Does swing size matter?', idea: 'For small swings (under about 15°), hardly at all: a small swing and a bigger one take the same time. This is called isochronism.', fact: 'Galileo noticed it in 1583, timing a swinging lamp in Pisa cathedral against his own pulse. For big swings the period grows: about 2% longer at 30°, 7% at 60°.', tryIt: 'Set the right pendulum to 60° and watch it fall behind the 10° one.' },
    ta: { title: 'ஆட்டத்தின் அளவு முக்கியமா?', idea: 'சிறிய ஆட்டங்களுக்கு (சுமார் 15°-க்குக் கீழ்) கிட்டத்தட்ட இல்லை: சிறிய ஆட்டமும் பெரிய ஆட்டமும் ஒரே நேரம் எடுக்கும். இதை சம கால ஆட்டம் என்பர்.', fact: '1583-இல் கலிலியோ பைசா தேவாலயத்தில் ஆடும் விளக்கைத் தன் நாடித்துடிப்பால் அளந்து இதைக் கண்டார். பெரிய ஆட்டங்களில் அலைவு நேரம் கூடும்: 30°-இல் சுமார் 2%, 60°-இல் 7%.', tryIt: 'வலது ஊசலை 60°-க்கு வைத்து, அது 10° ஊசலை விடப் பின்தங்குவதைப் பாருங்கள்.' },
  },
  length: {
    en: { title: 'Length is the key', idea: 'A longer string makes a slower swing. The period grows with the square root of the length: T ∝ √L.', fact: 'Make the string 4 times longer and the period only doubles. 25 cm → 1.0 s, 1 m → 2.0 s, 4 m → 4.0 s.', tryIt: 'Slide to 25 cm, then 100 cm. Does T double?' },
    ta: { title: 'நீளமே முக்கியம்', idea: 'நீளமான நூல் மெதுவான ஆட்டத்தைத் தரும். அலைவு நேரம் நீளத்தின் வர்க்கமூலத்துடன் கூடும்: T ∝ √L.', fact: 'நூலை 4 மடங்கு நீளமாக்கினால் அலைவு நேரம் இரண்டு மடங்கு மட்டுமே. 25 cm → 1.0 s, 1 m → 2.0 s, 4 m → 4.0 s.', tryIt: '25 cm-க்கு, பிறகு 100 cm-க்கு நகர்த்துங்கள். T இரட்டிக்கிறதா?' },
  },
  gravity: {
    en: { title: 'Gravity sets the pace', idea: 'Stronger gravity pulls the bob back faster, so it swings faster: T = 2π√(L/g).', fact: 'On the Moon, gravity is one-sixth of Earth\'s: a 1 m pendulum takes about 4.9 s instead of 2.0 s. On Jupiter it takes 1.3 s. Scientists measure g with pendulums, just as you did.', tryIt: 'Take the same pendulum to the Moon, then to Jupiter.' },
    ta: { title: 'புவியீர்ப்பே வேகத்தை நிர்ணயிக்கிறது', idea: 'வலுவான புவியீர்ப்பு குண்டை வேகமாகத் திரும்ப இழுக்கிறது, அதனால் வேகமாக ஆடும்: T = 2π√(L/g).', fact: 'நிலவில் புவியீர்ப்பு பூமியின் ஆறில் ஒரு பங்கு: 1 m ஊசல் 2.0 s-க்குப் பதில் சுமார் 4.9 s எடுக்கும். வியாழனில் 1.3 s. நீங்கள் செய்தது போலவே விஞ்ஞானிகள் ஊசல் மூலம் g-ஐ அளக்கிறார்கள்.', tryIt: 'அதே ஊசலை நிலவுக்கும், பிறகு வியாழனுக்கும் எடுத்துச் செல்லுங்கள்.' },
  },
  energy: {
    en: { title: 'Energy swings too', idea: 'At the ends of the swing the bob stops for an instant: all its energy is stored (potential energy). At the bottom it is fastest: all motion (kinetic energy).', fact: 'The energy keeps changing form, PE → KE → PE, but the total stays the same. Air and friction slowly take some away, so a real swing gets smaller and smaller.', tryIt: 'Watch the two bars trade places as it swings. Turn on air resistance.' },
    ta: { title: 'ஆற்றலும் ஆடுகிறது', idea: 'ஆட்டத்தின் முனைகளில் குண்டு ஒரு கணம் நிற்கிறது: அதன் முழு ஆற்றலும் நிலை ஆற்றல். அடியில் அது மிக வேகமாக இருக்கிறது: முழுவதும் இயக்க ஆற்றல்.', fact: 'ஆற்றல் வடிவம் மாறிக்கொண்டே இருக்கும், நிலை → இயக்கம் → நிலை, ஆனால் மொத்தம் மாறாது. காற்றும் உராய்வும் சிறிது சிறிதாக எடுப்பதால் உண்மையான ஆட்டம் சிறிதாகிக் கொண்டே போகும்.', tryIt: 'ஆடும்போது இரண்டு பட்டைகளும் இடம் மாறுவதைப் பாருங்கள். காற்றுத் தடையை இயக்குங்கள்.' },
  },
  life: {
    en: { title: 'Pendulums in real life', idea: 'A pendulum keeps steady time, so for 300 years it ran the world\'s clocks. A pendulum 99.4 cm long takes exactly 2 s: one second each way, the seconds pendulum.', fact: 'Also: a playground swing is a pendulum (that is why you pump at the right moment), a metronome keeps music in time, Foucault\'s pendulum showed that the Earth turns, and seismographs use pendulums to record earthquakes.', tryIt: 'This is a seconds pendulum. Does it tick once a second?' },
    ta: { title: 'நிஜ வாழ்வில் ஊசல்கள்', idea: 'ஊசல் சீரான நேரம் காட்டுவதால், 300 ஆண்டுகள் உலகின் கடிகாரங்களை இயக்கியது. 99.4 cm நீள ஊசல் சரியாக 2 s எடுக்கும்: ஒவ்வொரு பக்கமும் ஒரு வினாடி, வினாடி ஊசல்.', fact: 'மேலும்: விளையாட்டு ஊஞ்சல் ஒரு ஊசல், மெட்ரோனோம் இசையை நேரத்தில் வைக்கிறது, ஃபூக்கோவின் ஊசல் பூமி சுழல்வதைக் காட்டியது, நிலநடுக்கமானிகள் ஊசல் மூலம் நிலநடுக்கங்களைப் பதிவு செய்கின்றன.', tryIt: 'இது ஒரு வினாடி ஊசல். ஒவ்வொரு வினாடிக்கும் ஒருமுறை டிக் செய்கிறதா?' },
  },
};
/** "Go deeper": more of each idea, and a worked example with numbers. */
type Deep = { points: string[]; example: string };
const DEEP: Record<TabId, Record<Lang, Deep>> = {
  parts: {
    en: { points: [
      'Mean position: where the bob rests, straight below the pivot. Extreme positions: the two ends of the swing, where it stops for an instant.',
      'The effective length L is measured from the pivot to the CENTRE of the bob, not just the string.',
      'Why it swings back: pulled aside, part of gravity (mg sin θ) points back towards the middle. This restoring force is what makes it oscillate. For small swings this is simple harmonic motion.',
      'To time it well, time 20 oscillations and divide by 20: your reaction-time mistake gets 20 times smaller.',
    ], example: '20 oscillations take 36 s → T = 36 ÷ 20 = 1.8 s, and f = 1 ÷ 1.8 = 0.56 Hz.' },
    ta: { points: [
      'நடுநிலை: தொங்கு புள்ளிக்கு நேர் கீழே குண்டு ஓய்வில் இருக்கும் இடம். முனை நிலைகள்: ஆட்டத்தின் இரண்டு முனைகள், அங்கு ஒரு கணம் நிற்கும்.',
      'பயனுள்ள நீளம் L என்பது தொங்கு புள்ளியிலிருந்து குண்டின் மையம் வரை அளக்கப்படுகிறது, நூல் மட்டும் அல்ல.',
      'ஏன் திரும்பி வருகிறது: பக்கமாக இழுத்தால், புவியீர்ப்பின் ஒரு பகுதி (mg sin θ) நடுவை நோக்கித் திருப்புகிறது. இந்த மீட்சி விசையே அலைவை உண்டாக்குகிறது. சிறிய ஆட்டங்களில் இது எளிய சீரிசை இயக்கம்.',
      'சரியாக நேரம் அளக்க, 20 அலைவுகளை அளந்து 20-ஆல் வகுங்கள்: உங்கள் எதிர்வினை நேரப் பிழை 20 மடங்கு குறையும்.',
    ], example: '20 அலைவுகள் 36 s எடுக்கின்றன → T = 36 ÷ 20 = 1.8 s, f = 1 ÷ 1.8 = 0.56 Hz.' },
  },
  weight: {
    en: { points: [
      'Same reason as falling: a heavy stone and a light stone dropped together land together (without air). Galileo argued this against Aristotle, who said heavy things fall faster.',
      'In T = 2π√(L/g) there is no m: the mass cancels out of the equation of motion.',
      'Careful: a bigger bob moves its centre lower, which makes L a little longer. Always measure L to the bob\'s centre.',
      'Very light, big bobs (a paper ball, a balloon) ARE slowed by air, so use a small, heavy bob. That is also why your phone makes a good bob.',
    ], example: 'L = 70 cm: a 50 g bob, a 200 g phone and a 5 kg weight all have T = 2π√(0.70 ÷ 9.81) = 1.68 s.' },
    ta: { points: [
      'விழுவதற்கும் இதே காரணம்: கனமான கல்லும் லேசான கல்லும் ஒன்றாகப் போட்டால் ஒன்றாக விழும் (காற்று இல்லையெனில்). கனமானவை வேகமாக விழும் என்ற அரிஸ்டாட்டிலின் கருத்தை கலிலியோ மறுத்தார்.',
      'T = 2π√(L/g)-இல் m இல்லை: இயக்கச் சமன்பாட்டில் நிறை நீங்கிவிடுகிறது.',
      'கவனம்: பெரிய குண்டின் மையம் கீழே போவதால் L சற்று நீளமாகும். எப்போதும் L-ஐ குண்டின் மையம் வரை அளங்கள்.',
      'மிக லேசான பெரிய குண்டுகளை (காகிதப் பந்து, பலூன்) காற்று மெதுவாக்கும், அதனால் சிறிய கனமான குண்டைப் பயன்படுத்துங்கள். அதனால்தான் உங்கள் தொலைபேசி நல்ல குண்டு.',
    ], example: 'L = 70 cm: 50 g குண்டு, 200 g தொலைபேசி, 5 kg எடை அனைத்திற்கும் T = 2π√(0.70 ÷ 9.81) = 1.68 s.' },
  },
  swing: {
    en: { points: [
      'Bigger swings take a little longer: T ≈ T₀ × (1 + θ₀²/16), with θ₀ in radians.',
      'How much longer: 10° → +0.2%, 20° → +0.8%, 30° → +1.7%, 60° → +7.3%, 90° → +18%.',
      'That is why experiments say: keep the swing small (under 10–15°) when measuring.',
      'Air slowly makes the swing smaller (damping), but the period stays the same. That is how a clock keeps time even as the swing dies down.',
    ], example: 'L = 80 cm: at 10°, T = 1.797 s; at 60°, T = 1.925 s, about 0.13 s slower each swing. After 14 swings it is a whole swing behind.' },
    ta: { points: [
      'பெரிய ஆட்டங்கள் சற்று அதிக நேரம் எடுக்கும்: T ≈ T₀ × (1 + θ₀²/16), θ₀ ரேடியனில்.',
      'எவ்வளவு அதிகம்: 10° → +0.2%, 20° → +0.8%, 30° → +1.7%, 60° → +7.3%, 90° → +18%.',
      'அதனால்தான் சோதனைகளில்: அளக்கும்போது ஆட்டத்தைச் சிறிதாக (10–15°-க்குக் கீழ்) வைக்கச் சொல்கிறார்கள்.',
      'காற்று ஆட்டத்தை மெல்லச் சிறிதாக்கும் (தணிவு), ஆனால் அலைவு நேரம் மாறாது. அதனால்தான் ஆட்டம் குறைந்தாலும் கடிகாரம் சரியான நேரம் காட்டுகிறது.',
    ], example: 'L = 80 cm: 10°-இல் T = 1.797 s; 60°-இல் T = 1.925 s, ஒவ்வொரு ஆட்டத்திலும் சுமார் 0.13 s மெதுவு. 14 ஆட்டங்களுக்குப் பிறகு ஒரு முழு ஆட்டம் பின்தங்கும்.' },
  },
  length: {
    en: { points: [
      'Square both sides: T² = (4π²/g) × L. So a graph of T² against L is a straight line through the origin, and its slope is 4π²/g. That is exactly how you found g in the lab.',
      'To double the period, make the string 4 times longer. To halve it, make it 4 times shorter.',
      'The seconds pendulum: L = g/π² ≈ 99.4 cm gives T = 2 s.',
      'In real clocks, heat makes the metal rod expand, so the clock runs slow in summer. A nut under the bob adjusts L to correct it.',
    ], example: 'T at 25 cm = 1.00 s. At 100 cm (4×): T = 2.01 s (2×). At 225 cm (9×): T = 3.01 s (3×).' },
    ta: { points: [
      'இரு பக்கமும் வர்க்கப்படுத்தினால்: T² = (4π²/g) × L. எனவே T²-க்கும் L-க்கும் வரைபடம் ஆதி வழியே செல்லும் நேர்கோடு, அதன் சாய்வு 4π²/g. ஆய்வகத்தில் நீங்கள் g-ஐக் கண்டது இப்படித்தான்.',
      'அலைவு நேரத்தை இரட்டிக்க, நூலை 4 மடங்கு நீளமாக்குங்கள். பாதியாக்க, 4 மடங்கு குறைக்கவும்.',
      'வினாடி ஊசல்: L = g/π² ≈ 99.4 cm என்றால் T = 2 s.',
      'உண்மையான கடிகாரங்களில், வெப்பத்தால் உலோகக் கம்பி நீள்வதால் கோடையில் கடிகாரம் மெதுவாக ஓடும். குண்டின் கீழுள்ள திருகு L-ஐச் சரிசெய்கிறது.',
    ], example: '25 cm-இல் T = 1.00 s. 100 cm-இல் (4×): T = 2.01 s (2×). 225 cm-இல் (9×): T = 3.01 s (3×).' },
  },
  gravity: {
    en: { points: [
      'Turn the formula round to measure gravity: g = 4π²L / T².',
      'g is not the same everywhere on Earth: about 9.78 m/s² at the equator and 9.83 at the poles, and a little less on mountains.',
      'In 1672 a pendulum clock taken near the equator ran slow. It was one of the first clues that the Earth bulges at the equator.',
      'Where things float (a space station), there is no swing at all: nothing pulls the bob back.',
    ], example: 'L = 1.00 m and T = 2.006 s → g = 4 × 9.87 × 1.00 ÷ 2.006² = 9.81 m/s².' },
    ta: { points: [
      'புவியீர்ப்பை அளக்கச் சூத்திரத்தை மாற்றுங்கள்: g = 4π²L / T².',
      'பூமியில் g எல்லா இடத்திலும் ஒன்றல்ல: பூமத்திய ரேகையில் சுமார் 9.78 m/s², துருவங்களில் 9.83, மலைகளில் சற்றுக் குறைவு.',
      '1672-இல் பூமத்திய ரேகை அருகே எடுத்துச் சென்ற ஊசல் கடிகாரம் மெதுவாக ஓடியது. பூமி பூமத்திய ரேகையில் புடைத்துள்ளது என்பதற்கு இது முதல் சான்றுகளில் ஒன்று.',
      'பொருட்கள் மிதக்கும் இடத்தில் (விண்வெளி நிலையம்) ஆட்டமே இல்லை: குண்டைத் திரும்ப இழுக்க எதுவும் இல்லை.',
    ], example: 'L = 1.00 m, T = 2.006 s → g = 4 × 9.87 × 1.00 ÷ 2.006² = 9.81 m/s².' },
  },
  energy: {
    en: { points: [
      'Stored (potential) energy: PE = m g h, where h = L(1 − cos θ) is how high the bob is lifted.',
      'Motion (kinetic) energy: KE = ½ m v². At the bottom all PE has become KE, so v = √(2 g h).',
      'm is in both, so it cancels again: the speed does not depend on the mass either.',
      'Energy lost to air becomes a tiny bit of heat. A pendulum clock gives the bob a small push every swing (the escapement) to replace it.',
    ], example: 'L = 0.8 m pulled to 30°: h = 0.8 × (1 − 0.866) = 0.107 m, so at the bottom v = √(2 × 9.81 × 0.107) = 1.45 m/s.' },
    ta: { points: [
      'சேமித்த (நிலை) ஆற்றல்: PE = m g h, இங்கு h = L(1 − cos θ) என்பது குண்டு உயர்த்தப்பட்ட உயரம்.',
      'இயக்க ஆற்றல்: KE = ½ m v². அடியில் PE முழுவதும் KE ஆகிறது, எனவே v = √(2 g h).',
      'இரண்டிலும் m உள்ளதால் மீண்டும் நீங்குகிறது: வேகமும் நிறையைச் சார்ந்தது அல்ல.',
      'காற்றில் இழக்கும் ஆற்றல் சிறு வெப்பமாகிறது. ஊசல் கடிகாரம் ஒவ்வொரு ஆட்டத்திலும் குண்டுக்குச் சிறு தள்ளு (எஸ்கேப்மென்ட்) கொடுத்து அதை ஈடு செய்கிறது.',
    ], example: 'L = 0.8 m, 30°-க்கு இழுத்தால்: h = 0.8 × (1 − 0.866) = 0.107 m, அடியில் v = √(2 × 9.81 × 0.107) = 1.45 m/s.' },
  },
  life: {
    en: { points: [
      'Christiaan Huygens built the first pendulum clock in 1656. Clocks went from losing about 15 minutes a day to about 15 seconds.',
      'On a playground swing you pump at the ends, in time with its natural period. Pushing in time with the natural swing is called resonance.',
      'A metronome is an upside-down pendulum: slide its weight up (longer) and it ticks slower.',
      'Tall buildings use giant pendulums to stay steady in wind: Taipei 101 has a 660-tonne ball. Foucault\'s pendulum turns slowly as the Earth turns, about 3.4° an hour in Chennai.',
    ], example: 'Seconds pendulum: T = 2π√(0.994 ÷ 9.81) = 2.00 s, exactly 1 s for each side. 1 tick a second, 86,400 a day.' },
    ta: { points: [
      'கிறிஸ்டியான் ஹைகன்ஸ் 1656-இல் முதல் ஊசல் கடிகாரத்தை உருவாக்கினார். கடிகாரங்கள் ஒரு நாளில் சுமார் 15 நிமிடம் தவறுவதிலிருந்து சுமார் 15 வினாடிக்கு மேம்பட்டன.',
      'ஊஞ்சலில் முனைகளில், அதன் இயல்பான நேரத்துடன் சேர்ந்து உந்துகிறீர்கள். இயல்பான ஆட்டத்துடன் சேர்ந்து தள்ளுவது ஒத்ததிர்வு எனப்படும்.',
      'மெட்ரோனோம் தலைகீழ் ஊசல்: அதன் எடையை மேலே நகர்த்தினால் (நீளம் கூடும்) மெதுவாக டிக் செய்யும்.',
      'உயரமான கட்டடங்கள் காற்றில் நிலையாக இருக்க பெரிய ஊசல்களைப் பயன்படுத்துகின்றன: தைபே 101-இல் 660 டன் பந்து உள்ளது. பூமி சுழல்வதால் ஃபூக்கோ ஊசல் மெல்லத் திரும்புகிறது, சென்னையில் மணிக்கு சுமார் 3.4°.',
    ], example: 'வினாடி ஊசல்: T = 2π√(0.994 ÷ 9.81) = 2.00 s, ஒவ்வொரு பக்கமும் சரியாக 1 s. வினாடிக்கு 1 டிக், நாளுக்கு 86,400.' },
  },
};
const TABS: TabId[] = ['parts', 'weight', 'swing', 'length', 'gravity', 'energy', 'life'];
const PLANETS = [{ id: 'moon', name: 'Moon', g: 1.62 }, { id: 'mars', name: 'Mars', g: 3.71 }, { id: 'earth', name: 'Earth', g: 9.81 }, { id: 'jupiter', name: 'Jupiter', g: 24.79 }];
const WEIGHTS = [{ kg: 0.05, label: '50 g' }, { kg: 0.2, label: '200 g' }, { kg: 1, label: '1 kg' }, { kg: 5, label: '5 kg' }];
const COLORS = ['#ff7a59', '#4fc3f7', '#ffcc33', '#9b7bff'];

const pend = (o: Partial<SimPendulum>): SimPendulum => ({ lengthM: 0.6, g: 9.81, massKg: 0.2, color: '#ff7a59', theta: 0.26, omega: 0, ...o });

export function ExploreView() {
  const [tab, setTab] = useState<TabId>('parts');
  const [lang, setLang] = useState<Lang>(getLanguage());
  const [seen, setSeen] = useState<Set<TabId>>(new Set(['parts']));
  const canvas = useRef<HTMLCanvasElement>(null);
  const sim = useRef<PendulumSim | null>(null);
  const [readout, setReadout] = useState<Record<string, string>>({});
  const [lengthCm, setLengthCm] = useState(25);
  const [amp, setAmp] = useState(60);
  const [planet, setPlanet] = useState('earth');
  const [air, setAir] = useState(false);
  const [energy, setEnergy] = useState({ pe: 1, ke: 0 });
  const lab = useLab();
  const lessonId = chapterLessonId();
  useEffect(() => { if (lessonId) lab.open(lessonId); }, [lessonId]); // eslint-disable-line react-hooks/exhaustive-deps

  // build the simulation for the tab
  useEffect(() => {
    if (!canvas.current) return;
    const s = new PendulumSim(canvas.current);
    sim.current = s;
    s.viewM = 1.15; s.showLabels = true;
    if (tab === 'parts') s.pends = [pend({ lengthM: 0.8, theta: 0.35, label: 'bob' })];
    if (tab === 'weight') s.pends = WEIGHTS.map((w, i) => pend({ lengthM: 0.7, massKg: w.kg, color: COLORS[i]!, label: w.label }));
    if (tab === 'swing') s.pends = [pend({ lengthM: 0.8, theta: (10 * Math.PI) / 180, label: '10°' }), pend({ lengthM: 0.8, theta: (amp * Math.PI) / 180, color: '#4fc3f7', label: `${amp}°` })];
    if (tab === 'length') { s.viewM = 2.1; s.pends = [pend({ lengthM: 0.25, label: '25 cm' }), pend({ lengthM: lengthCm / 100, color: '#4fc3f7', label: `${lengthCm} cm` })]; }
    if (tab === 'gravity') { const pl = PLANETS.find((p) => p.id === planet)!; s.pends = [pend({ lengthM: 1, g: 9.81, label: 'Earth', theta: 0.3 }), pend({ lengthM: 1, g: pl.g, color: '#9b7bff', label: pl.name, theta: 0.3 })]; s.viewM = 1.25; }
    if (tab === 'energy') s.pends = [pend({ lengthM: 0.8, theta: 0.6, damping: air ? 0.25 : 0 })];
    if (tab === 'life') { s.viewM = 1.1; s.pends = [pend({ lengthM: 0.994, theta: 0.2, color: '#ffcc33', label: 'seconds pendulum' })]; }
    if (tab === 'energy') s.onFrame = (ps) => { const p = ps[0]!; const h = 1 - Math.cos(p.theta), pe = 9.81 * p.lengthM * h, ke = 0.5 * (p.lengthM * p.omega) ** 2; const tot = Math.max(1e-6, 9.81 * p.lengthM * (1 - Math.cos(0.6))); setEnergy({ pe: pe / tot, ke: ke / tot }); };
    return () => { s.dispose(); sim.current = null; };
  }, [tab, lengthCm, amp, planet, air]); // eslint-disable-line react-hooks/exhaustive-deps

  // the numbers under the simulation
  useEffect(() => {
    if (tab === 'weight') setReadout(Object.fromEntries(WEIGHTS.map((w) => [w.label, `T = ${periodOf(0.7, 9.81).toFixed(2)} s`])));
    else if (tab === 'swing') setReadout({ '10°': `T = ${periodOf(0.8, 9.81, (10 * Math.PI) / 180).toFixed(3)} s`, [`${amp}°`]: `T = ${periodOf(0.8, 9.81, (amp * Math.PI) / 180).toFixed(3)} s` });
    else if (tab === 'length') setReadout({ '25 cm': `T = ${periodOf(0.25, 9.81).toFixed(2)} s`, [`${lengthCm} cm`]: `T = ${periodOf(lengthCm / 100, 9.81).toFixed(2)} s`, ratio: `× ${(Math.sqrt(lengthCm / 25)).toFixed(2)}` });
    else if (tab === 'gravity') { const pl = PLANETS.find((p) => p.id === planet)!; setReadout({ Earth: `T = ${periodOf(1, 9.81).toFixed(2)} s`, [pl.name]: `T = ${periodOf(1, pl.g).toFixed(2)} s`, gravity: `${pl.g} m/s²` }); }
    else if (tab === 'parts') setReadout({ 'L': '80 cm', 'T': `${periodOf(0.8, 9.81).toFixed(2)} s`, 'f': `${(1 / periodOf(0.8, 9.81)).toFixed(2)} Hz` });
    else if (tab === 'life') setReadout({ 'L': '99.4 cm', 'T': `${periodOf(0.994, 9.81).toFixed(2)} s`, 'each way': '1.00 s' });
    else setReadout({});
  }, [tab, lengthCm, amp, planet]);

  // read the idea aloud when the tab changes
  useEffect(() => { void speak(`${T[tab][lang].title}. ${T[tab][lang].idea}`, lang); return () => stopSpeaking(); }, [tab, lang]);

  function open(t: TabId) {
    tap(); setTab(t);
    const n = new Set(seen); n.add(t); setSeen(n);
    if (n.size >= 4 && lessonId) useLab.getState().mark('explore');
  }
  const tx = T[tab][lang];
  return (
    <main className="page explore">
      <header className="topbar">
        <button className="icon-btn" onClick={() => { stopSpeaking(); navigate(`/chapter/${PENDULUM_CHAPTER}`); }} aria-label="Back"><Icon name="back" /></button>
        <span className="topbar-title">Pendulum Explorer</span>
        <button className="lang-btn" onClick={() => { const l = lang === 'en' ? 'ta' : 'en'; setLanguage(l); setLang(l); }}>{lang === 'en' ? 'தமிழ்' : 'EN'}</button>
      </header>
      <nav className="explore-tabs" aria-label="Ideas">
        {TABS.map((t) => <button key={t} className={`${tab === t ? 'on' : ''} ${seen.has(t) ? 'seen' : ''}`} onClick={() => open(t)}>{T[t][lang].title}</button>)}
      </nav>
      <section className="card" key={tab}>
        <h2>{tx.title}</h2>
        <p lang={lang}>{tx.idea}</p>
        <canvas ref={canvas} className="sim-canvas" aria-label="A pendulum you can drag and let go" />
        {Object.keys(readout).length > 0 && <div className="sim-readout">{Object.entries(readout).map(([k, v], i) => <span key={k} className={i === 1 ? 'hi' : ''}>{k}: {v}</span>)}</div>}
        <div className="sim-controls">
          {tab === 'weight' && <p className="small">All four bobs have different weights. Their periods are the same.</p>}
          {tab === 'swing' && <label>Right pendulum's swing: {amp}°<input type="range" min={10} max={80} step={5} value={amp} onChange={(e) => setAmp(Number(e.target.value))} /></label>}
          {tab === 'length' && <label>Right pendulum's length: {lengthCm} cm<input type="range" min={10} max={200} step={5} value={lengthCm} onChange={(e) => setLengthCm(Number(e.target.value))} /></label>}
          {tab === 'gravity' && <div className="planets">{PLANETS.map((p) => <button key={p.id} className={planet === p.id ? 'on' : ''} onClick={() => { tap(); setPlanet(p.id); }}>{p.name}<small>g = {p.g}</small></button>)}</div>}
          {tab === 'energy' && (
            <>
              <div className="energy-bars">
                <div><i style={{ height: `${Math.round(Math.min(1, energy.pe) * 70) + 4}px`, background: '#9b7bff' }} />Stored (PE)</div>
                <div><i style={{ height: `${Math.round(Math.min(1, energy.ke) * 70) + 4}px`, background: '#ff7a59' }} />Motion (KE)</div>
                <div><i style={{ height: `${Math.round(Math.min(1, energy.pe + energy.ke) * 70) + 4}px`, background: '#58cc02' }} />Total</div>
              </div>
              <label className="toggle"><span>Air resistance</span><input type="checkbox" checked={air} onChange={(e) => setAir(e.target.checked)} /></label>
            </>
          )}
          <button className="btn" onClick={() => {
            tap(); const sm = sim.current; if (!sm) return;
            if (tab === 'swing') { const [a, b] = sm.pends; if (a && b) { a.theta = (10 * Math.PI) / 180; b.theta = (amp * Math.PI) / 180; a.omega = b.omega = 0; } }
            else sm.release(tab === 'energy' ? 34 : 15);
          }}><Icon name="replay" /> Let go together</button>
        </div>
        <div className="fact-box" lang={lang}><b>💡</b>{tx.fact}</div>
        <div className="try-it" lang={lang}>👉 {tx.tryIt}</div>
        <details className="deeper" lang={lang}>
          <summary>{lang === 'ta' ? 'மேலும் ஆழமாக' : 'Go deeper'}</summary>
          <ul>{DEEP[tab][lang].points.map((pt) => <li key={pt}>{pt}</li>)}</ul>
          <div className="worked"><b>{lang === 'ta' ? 'கணக்கு' : 'Worked example'}</b>{DEEP[tab][lang].example}</div>
        </details>
      </section>
      <div className="sticky-actions">
        {TABS.indexOf(tab) < TABS.length - 1
          ? <button className="btn primary big" onClick={() => open(TABS[TABS.indexOf(tab) + 1]!)}>Next idea: {T[TABS[TABS.indexOf(tab) + 1]!][lang].title} <Icon name="next" /></button>
          : <button className="btn primary big" onClick={() => { if (lessonId) useLab.getState().mark('explore'); navigate(`/chapter/${PENDULUM_CHAPTER}`); }}><Icon name="check" /> Done exploring</button>}
      </div>
    </main>
  );
}
