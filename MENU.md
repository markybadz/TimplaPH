# Updating the online menu

TimplaPH reads its recipes and dish photos from this repository, so new or edited dishes reach everyone's phone without a new app release. The app keeps working offline with the recipes built into it, plus the last menu it downloaded.

## How it works

1. You change a dish in `data/` or a photo in `www/img/dishes/` on the `main` branch.
2. The **Publish online menu** action checks every recipe, shrinks big photos, and rebuilds `www/menu.json`. If a recipe has a mistake, the action fails, shows what is wrong, and nothing is published. The app is never sent a broken menu.
3. Phones check `www/menu.json` on GitHub when the app opens or comes back to the screen, at most every 3 hours. People can also tap **About > Check for new recipes**. GitHub can take about 5 minutes to serve the new file.
4. The app downloads only the photos that are new or changed and keeps them for offline use.

## Add a dish on the GitHub website

1. Open `data/` and pick the file for the category, for example `data/04-meat.json`. New web dishes can go in `data/10-web-extras.json`.
2. Click the pencil icon. Copy an existing dish (from `{` to `}`), paste it after a comma, and change the fields:

| Field | What to put |
| --- | --- |
| `id` | Lowercase words with dashes, unique, e.g. `pork-giniling`. It is also the photo name. |
| `name`, `local` | English name, and the Filipino name (or `""`). |
| `cat` | One of `basics`, `appetizers`, `soups`, `meat`, `poultry`, `seafood`, `vegetables`, `rice-noodles`, `desserts`. |
| `meals` | Any of `breakfast`, `lunch`, `dinner`, `merienda`, `pulutan`, `party`, `holiday`, `drinks`, `side`. |
| `serves`, `servesText` | A number, and how it reads, e.g. `4` and `"4 to 6"`. |
| `prep`, `cook` | Minutes, as numbers. `wait` is optional text like `"overnight marinade"`. |
| `intro`, `tip` | Your own words. Don't paste text from other sites or books. |
| `ing` | One line per ingredient, starting with the amount, e.g. `"1/2 kg pork belly, cubed"`. A line starting with `## ` is a heading. |
| `steps` | One line per step. Write times like `20 minutes` so the app shows a timer button. |
| `pairs` | IDs of dishes that go well with it. |
| `src` | Links to the recipes you researched, e.g. `["https://panlasangpinoy.com/..."]`. Leave `[]` for cookbook dishes. |

3. Click **Commit changes** and commit to `main`. Check the **Actions** tab: a green tick on "Publish online menu" means it is live.

## Add or change a dish photo

- **Your own photo:** upload it to `www/img/dishes/` named `<id>.jpg` (for example `pork-giniling.jpg`). It shows as "Photo: TimplaPH". Only upload photos you took yourself.
- **A free photo from Wikimedia Commons:** run the **Fetch dish photos** action, or add the file plus an entry in `www/img/dishes/credits.json` with the title, author, license and page link.
- Don't use photos from recipe sites such as Panlasang Pinoy or Kawaling Pinoy. They are copyrighted.

To fix a wrong photo, upload a new file with the same name. Phones replace it on their next check.

## Remove a dish

Delete it from its `data/` file and remove its ID from other dishes' `pairs`. People who saved it keep the heart, but the dish no longer shows.

## When an app update is still needed

Text, ingredients, steps, new dishes and photos never need one. Changes to how the app works, such as new buttons or screens, still need a new build for Google Play.
