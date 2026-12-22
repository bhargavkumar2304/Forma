/**
 * The published work FORMA's numbers come from. Links are PubMed title searches rather than DOIs,
 * so that none can be mistyped into pointing somewhere wrong.
 */
export interface Reference {
  id: string;
  authors: string;
  year: number;
  title: string;
  source: string;
  url?: string;
}

const pubmed = (title: string): string => `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(title)}`;
const ref = (id: string, authors: string, year: number, title: string, source: string, linked = true): Reference => (linked ? { id, authors, year, title, source, url: pubmed(title) } : { id, authors, year, title, source });

export const REFERENCES: readonly Reference[] = [
  ref('mifflin1990', 'Mifflin MD, St Jeor ST, Hill LA, et al.', 1990, 'A new predictive equation for resting energy expenditure in healthy individuals', 'American Journal of Clinical Nutrition'),
  ref('katch', 'McArdle WD, Katch FI, Katch VL', 2014, 'Exercise Physiology: Nutrition, Energy, and Human Performance', 'Textbook, 8th edition', false),
  ref('hodgdon1984', 'Hodgdon JA, Beckett MB', 1984, 'Prediction of percent body fat for U.S. Navy men and women from body circumferences and height', 'Naval Health Research Center reports 84-11 and 84-29', false),
  ref('deurenberg1991', 'Deurenberg P, Weststrate JA, Seidell JC', 1991, 'Body mass index as a measure of body fatness: age- and sex-specific prediction formulas', 'British Journal of Nutrition'),
  ref('gallagher2000', 'Gallagher D, Heymsfield SB, Heo M, et al.', 2000, 'Healthy percentage body fat ranges: an approach for developing guidelines based on body mass index', 'American Journal of Clinical Nutrition'),
  ref('kouri1995', 'Kouri EM, Pope HG, Katz DL, Oliva P', 1995, 'Fat-free mass index in users and nonusers of anabolic-androgenic steroids', 'Clinical Journal of Sport Medicine'),
  ref('morton2018', 'Morton RW, Murphy KT, McKellar SR, et al.', 2018, 'A systematic review, meta-analysis and meta-regression of the effect of protein supplementation on resistance training-induced gains in muscle mass and strength in healthy adults', 'British Journal of Sports Medicine'),
  ref('helms2014prep', 'Helms ER, Aragon AA, Fitschen PJ', 2014, 'Evidence-based recommendations for natural bodybuilding contest preparation: nutrition and supplementation', 'Journal of the International Society of Sports Nutrition'),
  ref('helms2014protein', 'Helms ER, Zinn C, Rowlands DS, Brown SR', 2014, 'A systematic review of dietary protein during caloric restriction in resistance trained lean athletes: a case for higher intakes', 'International Journal of Sport Nutrition and Exercise Metabolism'),
  ref('garthe2011', 'Garthe I, Raastad T, Refsnes PE, Koivisto A, Sundgot-Borgen J', 2011, 'Effect of two different weight-loss rates on body composition and strength and power-related performance in elite athletes', 'International Journal of Sport Nutrition and Exercise Metabolism'),
  ref('iraki2019', 'Iraki J, Fitschen P, Espinar S, Helms E', 2019, 'Nutrition recommendations for bodybuilders in the off-season: a narrative review', 'Sports'),
  ref('alpert2005', 'Alpert SS', 2005, 'A limit on the energy transfer rate from the human fat store in hypophagia', 'Journal of Theoretical Biology'),
  ref('hall2008', 'Hall KD', 2008, 'What is the required energy deficit per unit weight loss?', 'International Journal of Obesity'),
  ref('byrne2018', 'Byrne NM, Sainsbury A, King NA, Hills AP, Wood RE', 2018, 'Intermittent energy restriction improves weight loss efficiency in obese men: the MATADOR study', 'International Journal of Obesity'),
  ref('trexler2014', 'Trexler ET, Smith-Ryan AE, Norton LE', 2014, 'Metabolic adaptation to weight loss: implications for the athlete', 'Journal of the International Society of Sports Nutrition'),
  ref('barakat2020', 'Barakat C, Pearson J, Escalante G, Campbell B, De Souza EO', 2020, 'Body recomposition: can trained individuals build muscle and lose fat at the same time?', 'Strength and Conditioning Journal'),
  ref('murphy2022', 'Murphy C, Koehler K', 2022, 'Energy deficiency impairs resistance training gains in lean mass but not strength: a meta-analysis and meta-regression', 'Scandinavian Journal of Medicine & Science in Sports'),
  ref('schoenfeld2017volume', 'Schoenfeld BJ, Ogborn D, Krieger JW', 2017, 'Dose-response relationship between weekly resistance training volume and increases in muscle mass: a systematic review and meta-analysis', 'Journal of Sports Sciences'),
  ref('schoenfeld2016frequency', 'Schoenfeld BJ, Ogborn D, Krieger JW', 2016, 'Effects of resistance training frequency on measures of muscle hypertrophy: a systematic review and meta-analysis', 'Sports Medicine'),
  ref('schoenfeld2021reps', 'Schoenfeld BJ, Grgic J, Van Every DW, Plotkin DL', 2021, 'Loading recommendations for muscle strength, hypertrophy, and local endurance: a re-examination of the repetition continuum', 'Sports'),
  ref('refalo2023', 'Refalo MC, Helms ER, Trexler ET, Hamilton DL, Fyfe JJ', 2023, 'Influence of resistance training proximity-to-failure on skeletal muscle hypertrophy: a systematic review with meta-analysis', 'Sports Medicine'),
  ref('zourdos2016', 'Zourdos MC, Klemp A, Dolan C, et al.', 2016, 'Novel resistance training-specific rating of perceived exertion scale measuring repetitions in reserve', 'Journal of Strength and Conditioning Research'),
  ref('bell2023', 'Bell L, Strafford BW, Coleman M, Androulakis Korakakis P, Nolan D', 2023, 'Integrating deloading into strength and physique sports training programmes: an international Delphi consensus approach', 'Sports Medicine - Open'),
  ref('bull2020', 'Bull FC, Al-Ansari SS, Biddle S, et al.', 2020, 'World Health Organization 2020 guidelines on physical activity and sedentary behaviour', 'British Journal of Sports Medicine'),
  ref('paluch2022', 'Paluch AE, Bajpai S, Bassett DR, et al.', 2022, 'Daily steps and all-cause mortality: a meta-analysis of 15 international cohorts', 'The Lancet Public Health'),
  ref('watson2015', 'Watson NF, Badr MS, Belenky G, et al.', 2015, 'Recommended amount of sleep for a healthy adult: a joint consensus statement of the American Academy of Sleep Medicine and Sleep Research Society', 'Sleep'),
  ref('warburton2011', 'Warburton DER, Jamnik VK, Bredin SSD, Gledhill N', 2011, 'The Physical Activity Readiness Questionnaire for Everyone (PAR-Q+) and electronic Physical Activity Readiness Medical Examination (ePARmed-X+)', 'Health & Fitness Journal of Canada', false),
];

const BY_ID = new Map(REFERENCES.map((r) => [r.id, r]));

export function findReference(id: string): Reference | undefined {
  return BY_ID.get(id);
}

/** Questions to answer honestly before starting. A "yes" means: talk to a doctor first. Adapted from the PAR-Q+. */
export const READINESS_QUESTIONS: readonly string[] = [
  'Has a doctor ever said you have a heart condition or high blood pressure?',
  'Do you feel pain in your chest at rest, in daily life, or when you are physically active?',
  'Do you lose balance because of dizziness, or have you lost consciousness in the last 12 months?',
  'Do you have a bone, joint or soft-tissue problem that could be made worse by becoming more active?',
  'Are you pregnant, or have you given birth in the last 6 months?',
  'Do you have, or have you had, an eating disorder?',
  'Do you take prescribed medication for a chronic condition (for example diabetes)?',
];

export const DISCLAIMER =
  'FORMA gives general fitness and nutrition guidance for healthy adults. It is not medical advice and does not replace a doctor, dietitian or physiotherapist. Its numbers are estimates that it corrects from your own data. Stop and seek care if you feel pain, dizziness or unwell.';
