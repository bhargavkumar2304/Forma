/**
 * What each food contains, or often contains when bought or cooked the usual way. Tags lean to the safe
 * side: a dish that only sometimes holds an allergen still carries it. Milk, egg, fish and shellfish
 * mostly follow from the food's source; everything else is listed here.
 */
import type { Allergen, DietStyle } from './types';

export const ALLERGENS: ReadonlyArray<{ id: Allergen; label: string; detail: string }> = [
  { id: 'milk', label: 'Milk', detail: 'Milk, curd, paneer, cheese, ghee, butter, whey' },
  { id: 'egg', label: 'Egg', detail: 'Eggs, mayonnaise, some naan and cakes' },
  { id: 'peanut', label: 'Peanut', detail: 'Peanuts (moongfali), peanut butter, chikki' },
  { id: 'treeNut', label: 'Tree nuts', detail: 'Almond, cashew, walnut, pistachio' },
  { id: 'gluten', label: 'Wheat and gluten', detail: 'Wheat, maida, suji, oats, barley. Hing powder often contains wheat too' },
  { id: 'soy', label: 'Soy', detail: 'Soya chunks, tofu, soy milk, soy sauce' },
  { id: 'legume', label: 'Dal, chana and beans', detail: 'Lentils, chickpeas, besan, rajma, peas, urad' },
  { id: 'fish', label: 'Fish', detail: 'All fish' },
  { id: 'shellfish', label: 'Prawns and shellfish', detail: 'Prawns, crab, lobster, mussels' },
  { id: 'sesame', label: 'Sesame (til)', detail: 'Til, tahini, sesame oil' },
  { id: 'mustard', label: 'Mustard', detail: 'Mustard oil, rai in tadka, pickles' },
  { id: 'coconut', label: 'Coconut', detail: 'Coconut, coconut milk, chutney' },
];
export const allergenLabel = (id: Allergen): string => ALLERGENS.find((a) => a.id === id)?.label ?? id;

const LISTED: Partial<Record<Allergen, string>> = {
  milk: 'naan paratha protein-bar pizza-margherita beef-burger burrito-bowl chicken-caesar-salad chicken-curry-rice chicken-sandwich pasta-bolognese omelette egg-bhurji dark-chocolate granola-bar granola muesli chicken-tikka tandoori-chicken chicken-biryani butter-chicken mutton-curry',
  egg: 'naan chicken-caesar-salad chicken-sandwich beef-burger protein-bar',
  peanut: 'peanut-butter peanuts mixed-nuts granola-bar protein-bar granola muesli dark-chocolate poha lemon-rice bhel-puri vada-pav peanut-chikki',
  treeNut: 'almond-milk almond-butter almonds walnuts cashews mixed-nuts pesto granola muesli granola-bar protein-bar dark-chocolate paneer-butter-masala butter-chicken veg-biryani chicken-biryani veg-pulao kheer gulab-jamun',
  gluten:
    'oats oat-milk pasta pasta-wholewheat bread-wholemeal bread-white bread-sourdough bagel tortilla-wrap pita couscous noodles-egg bran-flakes muesli granola cornflakes roti naan paratha upma seitan pizza-margherita beef-burger salmon-sushi chicken-sandwich fried-rice pasta-bolognese falafel tofu-stir-fry chicken-caesar-salad granola-bar protein-bar missi-roti puri aloo-paratha paneer-paratha thepla dalia dhokla samosa vada-pav pav-bhaji pani-puri bhel-puri gulab-jamun',
  soy: 'tofu-firm tofu-baked tempeh edamame soy-chunks soy-yogurt-protein soy-milk soya-chunk-curry tofu-stir-fry salmon-sushi fried-rice protein-bar granola-bar seitan dark-chocolate',
  legume:
    'edamame lentils-cooked chickpeas-cooked black-beans kidney-beans white-beans plant-protein peas green-beans hummus falafel baked-beans burrito-bowl dal dal-rice sambar rajma-chawal chana-masala idli dosa upma poha coconut-chutney roasted-chana sprouts moong-dal sattu besan missi-roti thepla besan-chilla moong-chilla masala-dosa uttapam dhokla khichdi curd-rice lemon-rice veg-pulao veg-biryani kadhi matar-paneer mixed-veg-sabzi samosa medu-vada vada-pav pav-bhaji pani-puri bhel-puri fried-rice',
  fish: 'chicken-caesar-salad',
  sesame: 'tahini hummus falafel sesame-oil salmon-sushi bagel beef-burger tofu-stir-fry fried-rice granola-bar muesli granola protein-bar thepla',
  mustard: 'mustard-oil coconut-chutney sambar poha upma lemon-rice curd-rice kadhi dhokla masala-dosa vada-pav fish-curry beef-burger chicken-sandwich chicken-caesar-salad raita baingan-bharta',
  coconut: 'coconut-chutney fish-curry granola granola-bar muesli',
};
const TAGS = new Map<string, Allergen[]>();
for (const [allergen, ids] of Object.entries(LISTED) as Array<[Allergen, string]>) for (const id of ids.split(' ')) TAGS.set(id, [...(TAGS.get(id) ?? []), allergen]);

/** Ids tagged above, for the test that catches typing mistakes. */
export const taggedFoodIds = (): string[] => [...TAGS.keys()];

export function allergensOf(id: string, source: 'plant' | 'dairy' | 'egg' | 'fish' | 'meat'): Allergen[] {
  const out = new Set(TAGS.get(id));
  if (source === 'dairy') out.add('milk');
  if (source === 'egg') out.add('egg');
  if (source === 'fish') out.add(id === 'shrimp' ? 'shellfish' : 'fish');
  return [...out];
}

/** Root vegetables, fungi, sprouts and dishes that are built on them or on onion and garlic, plus honey and cheeses set with animal rennet. */
const NOT_JAIN = new Set(
  'onion carrot potato-boiled sweet-potato mushrooms eggplant tempeh sprouts hummus falafel pesto parmesan cheddar mozzarella feta cream-cheese-light granola granola-bar protein-bar pizza-margherita baked-beans tofu-stir-fry aloo-paratha aloo-gobi masala-dosa uttapam baingan-bharta mixed-veg-sabzi veg-biryani paneer-butter-masala pav-bhaji samosa vada-pav pani-puri bhel-puri naan paneer-bhurji'.split(' '),
);
/** Dishes such as dal or poha stay in: they are commonly cooked without onion and garlic, and the app says so. */
export const isJain = (id: string): boolean => !NOT_JAIN.has(id);

export const DIET_INFO: Record<DietStyle, { label: string; detail: string }> = {
  omnivore: { label: 'Everything', detail: 'Meat, fish, dairy, eggs and plants' },
  pescatarian: { label: 'Fish, no meat', detail: 'Fish, dairy, eggs and plants' },
  vegetarian: { label: 'Vegetarian with eggs', detail: 'Dairy, eggs and plants' },
  eggFree: { label: 'Vegetarian, no eggs', detail: 'Dairy and plants' },
  jain: { label: 'Jain', detail: 'No eggs, onion, garlic or root vegetables' },
  vegan: { label: 'Vegan', detail: 'Plants only: no dairy, no eggs' },
};
