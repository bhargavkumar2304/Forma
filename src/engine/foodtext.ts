/**
 * What a food's name or ingredient list gives away about allergens and diet. Used for the large food
 * list, where nobody has checked each entry by hand, so it leans to the safe side and the app still
 * says that these foods are not checked.
 */
import type { Allergen, DietStyle } from './types';

/** One letter per allergen in the data files. */
export const ALLERGEN_LETTER: Record<Allergen, string> = { milk: 'm', egg: 'e', peanut: 'p', treeNut: 't', gluten: 'g', soy: 's', legume: 'l', fish: 'f', shellfish: 'h', sesame: 'n', mustard: 'u', coconut: 'c' };
const BY_LETTER = new Map(Object.entries(ALLERGEN_LETTER).map(([a, l]) => [l, a as Allergen]));
export const fromLetters = (letters: string): Allergen[] => [...letters].flatMap((l) => BY_LETTER.get(l) ?? []);

const FLOUR = 'wheat|flour|maida|atta|suji|sooji|rava|semolina|seitan|gluten|barley|rye|malt\\w*|oats?|oatmeal|granola|muesli|bran|bread\\w*|toast|bun|buns|pav|bagels?|rolls?|croissants?|croutons?|crackers?|pretzels?|rusks?|biscuits?|cookies?|cakes?|cupcakes?|brownies?|muffins?|pastr\\w+|pies?|tarts?|doughnuts?|donuts?|waffles?|pancakes?|crepes?|pizzas?|burgers?|sandwich\\w*|subs?|wraps?|burritos?|quesadillas?|tortillas?|pasta|macaroni|spaghetti|lasagna|ravioli|noodles?|ramen|maggi|vermicelli|semiya|sewai|couscous|bulgur|dalia|daliya|roti|rotis|chapp?att?is?|phulka|parath?as?|parotta|naan|kulcha|bhatura|puris?|poori|luchi|thepla|khakhra|mathri|samosas?|kachoris?|momos?|dumplings?|spring rolls?|stuffing|breaded|battered|nuggets?|gravy|soy sauce|teriyaki|beer|ale|lager|cereals?|upma|halwa|jalebi|gulab|balushahi|mysore|namkeen|bhujia|hing';
const MILK = 'milk\\w*|lactose|dairy|cream\\w*|butter|buttermilk|ghee|cheese\\w*|cheddar|mozzarella|parmesan|ricotta|feta|brie|paneer|chenn?a|curd|dahi|yogh?urts?|kefir|whey|casein\\w*|lassi|chaas|raita|kadhi|khoa|khoya|mawa|malai|makhani|makhanwala|rabdi|rabri|kheer|payasam|phirni|firni|kulfi|barfi|burfi|peda|pedha|rasgulla|rasmalai|sandesh|kalakand|gulab jamun|milkshakes?|shakes?|smoothies?|lattes?|cappuccino|mocha|custard|pudding|ice ?cream\\w*|gelato|chocolate\\w*|fudge|caramel|toffee|cakes?|cupcakes?|brownies?|muffins?|cookies?|biscuits?|croissants?|pastr\\w+|pies?|doughnuts?|donuts?|waffles?|pancakes?|pizzas?|quesadillas?|lasagna|alfredo|korma|naan|ranch|cheeseburgers?|chai|horlicks|bournvita|boost|mithai|halwa|laddoo|ladoo|laddu|korma|shahi|tikka|tandoori';
const EGG = 'eggs?|egg\\w+|anda|omelett?es?|mayonnaise|mayo|meringue|custard|quiche|frittata|cakes?|cupcakes?|brownies?|muffins?|cookies?|doughnuts?|donuts?|waffles?|pancakes?|crepes?|french toast|aioli|hollandaise|tartar sauce|tiramisu|eclairs?|souffles?|albumen|bhurji|ranch|caesar|coleslaw|surimi|breaded|battered|croissants?|pastr\\w+|macarons?|marshmallows?';
const WORDS: Record<Allergen, string> = {
  gluten: FLOUR,
  milk: MILK,
  egg: EGG,
  peanut: 'peanuts?|groundnuts?|moongfali|mungfali|chikki|satay|mixed nuts|trail mix|nut butter|granola|praline|snickers|chaat|sev|namkeen|poha',
  treeNut: 'nuts|almonds?|badam|cashews?|cashewnuts?|kaju|walnuts?|akhrot|pistachios?|pista|hazelnuts?|pecans?|macadamia|brazil ?nuts?|pine nuts?|chestnuts?|marzipan|nougat|nutella|praline|pesto|trail mix|granola|muesli|korma|shahi|kheer|halwa|barfi|burfi|laddoo|ladoo|laddu|baklava|dry ?fruits?|thandai|malai|kulfi|mithai',
  soy: 'soya?|soya?bean\\w*|soja|tofu|tempeh|edamame|miso|natto|soymilk|lecithin|teriyaki|textured vegetable protein|tvp|hydrolyzed vegetable protein|nutri ?nuggets?|meatless|vegetarian|veggie|meal maker|manchurian|chow ?mein|hakka|schezwan',
  legume: 'dals?|daal|dhal|lentils?|beans?|peas?|chickpeas?|garbanzos?|chana|channa|chole|chhole|gram|besan|moong|mung|masoor|urad|toor|tur|arhar|rajma|lobia|moth|matki|sattu|matar|mutter|hummus|falafel|sambar|sambhar|rasam|idlis?|dosas?|uttapam|vadas?|wada|bada|pakora|pakoda|pakodas|bhaji|bhajiya|bhajia|papads?|papadum|chilla|cheela|dhokla|khandvi|khaman|sev|bhujia|namkeen|boondi|mysore pak|puran|kadhi|gathiya|fafda|chakli|murukku|undhiyu|usal|misal|soya?|soya?bean\\w*|tofu|lupin|veggie|chaat|khichdi|pongal|kootu|gunpowder|podi|chutney',
  fish: 'fish\\w*|salmon|tuna|cod|tilapia|mackerel|bangda|sardines?|anchov\\w+|trout|herring|halibut|haddock|pollock|catfish|snapper|bass|flounder|sole|perch|pike|eel|carp|rohu|katla|catla|hilsa|ilish|pomfret|surmai|kingfish|swordfish|mahi|caviar|roe|surimi|sushi|sashimi|bombay duck|bombil|bream|grouper|whitefish|worcestershire|caesar|lox|smelt|shark|seafood|macher|meen|machh?li|basa|omega.?3',
  shellfish: 'shrimps?|prawns?|jhinga|crabs?|lobsters?|crayfish|crawfish|scallops?|clams?|oysters?|mussels?|squid|calamari|octopus|shellfish|seafood|surimi|chingri|krill|snails?|escargot|abalone|conch|jambalaya|gumbo|paella',
  sesame: 'sesame|til|tilgul|tahini|hummus|halvah?|gajak|rewri|revdi|gingelly|bagels?|za.?atar|everything|teriyaki|falafel|burgers?|buns?|sushi|hakka|manchurian',
  mustard: 'mustard|rai|sarson|kasundi|pickles?|pickled|achaa?r|chutney|sambar|sambhar|rasam|poriyal|thoran|kadhi|upma|poha|macher|shorshe|honey mustard|vinaigrette|dressing|mayonnaise|mayo|deviled|hot ?dogs?|ketchup|curry|masala|avial|dhokla|khandvi|lemon rice|curd rice|tamarind rice',
  coconut: 'coconuts?|nariyal|copra|avial|thoran|korma|malabar|goan|kerala|appam|puttu|ishtu|thai|pina colada|bounty|modak|chutney|vindaloo|xacuti|caldine|macaroons?|granola|sol ?kadh?i',
};
const make = (words: string): RegExp => new RegExp(`(^|[^a-z])(${words})(?![a-z])`, 'i');
const FIND = Object.entries(WORDS).map(([a, w]) => [a as Allergen, make(w)] as const);

/** Things that hold an allergen's word but not the allergen. */
const HARMLESS: ReadonlyArray<[RegExp, string]> = [
  [/(coconut|almond|soy|soya|oat|rice|cashew) ?(milk|cream)( yogh?urt)?|soymilk/gi, (' $1 ')],
  [/(peanut|almond|cashew|nut|apple|cocoa|shea) butter/gi, ' $1 '],
  [/cream of (tartar|wheat|rice)/gi, ' $1 '],
  [/butter ?(beans?|nut squash|lettuce|cup squash)/gi, ' $1 '],
  [/butternut/gi, ' '],
  [/egg ?plants?|eggless|egg[- ]free|no eggs?/gi, ' '],
  [/water ?chestnuts?|nutmeg|doughnut holes?/gi, ' '],
  [/(rice|corn|buckwheat|tapioca|potato|almond|coconut|ragi|jowar|bajra|gram|chickpea|millet|sorghum|amaranth) flour/gi, ' $1 '],
  [/rice (noodles?|cakes?|crackers?|vermicelli)|corn tortillas?|corn ?bread/gi, ' '],
  [/gluten[- ]free|(dairy|milk|lactose)[- ]free|non-?dairy|soy[- ]free|nut[- ]free/gi, ' '],
  [/crab ?apples?|oyster mushrooms?|fish mint|mock crab/gi, ' '],
  [/sweet ?rolls? of/gi, ' '],
];
const clean = (text: string): string => HARMLESS.reduce((t, [find, put]) => t.replace(find, put), text);

/** Allergens a name or ingredient list points to. An empty answer means "none seen", never "none inside". */
export function allergensInText(text: string): Allergen[] {
  const t = clean(text);
  const out = FIND.filter(([, re]) => re.test(t)).map(([a]) => a);
  // Soy is a legume, and so are peanuts for those who react to the family.
  return out.includes('soy') && !out.includes('legume') ? [...out, 'legume'] : out;
}

const MEAT = make('meats?|beef|veal|steaks?|pork|ham|bacon|sausages?|salami|pepperoni|prosciutto|pastrami|chorizo|hot ?dogs?|frankfurters?|bologna|lard|suet|chicken|murgh?|murg|turkey|duck|goose|quail|poultry|lamb|mutton|gosht|goat|keema|kheema|kebabs?|kababs?|nihari|haleem|rogan|venison|bison|deer|elk|rabbit|liver|kidneys?|tripe|giblets?|gizzards?|ribs|meatballs?|meatloaf|gelatin\\w*|jello|jell-o|marshmallows?|bone|broth|game|frog|turtle|emu|ostrich|animal fat|nuggets');
const NO_MEAT = /meatless|vegetarian|vegan|veggie|\bveg\b|kidney beans?|coconut meat|plant[- ]based|imitation|goat('s)? (milk|cheese)|soya? keema|mince ?pie|meat ?substitute/i;
const ROOT = make('onions?|pyaa?z|garlic|lahsun|potato\\w*|aloo|alu|batata|carrots?|gajar|radish\\w*|mooli|beet\\w*|turnips?|shalgam|ginger|yams?|suran|arbi|colocasia|cassava|tapioca|mushrooms?|honey|leeks?|shallots?|chives|scallions?|eggplants?|baingan|brinjal|alcohol|wine|beer|vodka|rum|whisk\\w+|gin|liqueur');

const EGG_DISH = make('eggs?|anda|omelett?es?|mayonnaise|meringue|quiche|frittata|albumen|bhurji');

/** Diets a food seems to fit, going by its words and allergens. */
export function dietsInText(text: string, allergens: readonly Allergen[]): DietStyle[] {
  const meat = !NO_MEAT.test(text) && MEAT.test(text);
  const fish = allergens.includes('fish') || allergens.includes('shellfish');
  const egg = EGG_DISH.test(clean(text)) && !/paneer bhurji/i.test(text);
  const milk = allergens.includes('milk');
  if (meat) return ['omnivore'];
  if (fish) return ['omnivore', 'pescatarian'];
  if (egg) return ['omnivore', 'pescatarian', 'vegetarian'];
  const out: DietStyle[] = ['omnivore', 'pescatarian', 'vegetarian', 'eggFree'];
  if (!ROOT.test(text)) out.push('jain');
  if (!milk && !/honey/i.test(text)) out.push('vegan');
  return out;
}
