# Food data

- `indian.txt`: written for FORMA. Typical estimates, edited by hand.
- `foods.txt`: written by `scripts/build-food-data.mjs`, do not edit by hand. Lines starting with
  - `u` and `s` come from USDA FoodData Central (FNDDS 2021-2023 and SR Legacy), public domain;
  - `p` come from [Open Food Facts](https://world.openfoodfacts.org), products sold in India. They are made available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/) (contents: Database Contents License). The `p` lines of this file are an adapted database under that same licence.

Allergens and diets in both files are read from names, ingredients and product tags. They are hints, not checked facts, and the app says so.
