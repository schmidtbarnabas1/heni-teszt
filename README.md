# Sportpedagógia – gyakorló kvíz

A static JavaScript study site with 996 questions built from the course material, in two question sets: 572 from the original course files and 424 from the combined `Sportpedagogia_teljes_tananyag.pdf`. It has no dependencies or build step to run, so GitHub Pages can host it as is.

**Question types:** true/false (Igaz/Hamis), single choice, multiple choice, and fill-in sentences with dropdowns (one or more blanks per sentence).

**Features:** pick the question source (*Kurzusanyagok*, *Teljes tananyag PDF* or both), pick topics and question types, choose how many questions, *Gyakorlás* mode (instant feedback) or *Vizsga* mode (graded at the end, with back/forward), retry the ones you got wrong, and per-topic progress saved in the browser (localStorage). Keyboard: `1`–`9` picks an answer, `Enter` checks or moves on.

## Put it on GitHub Pages

1. Create a new repository on GitHub, for example `sportpedagogia-quiz`.
2. Upload the contents of this folder: `index.html`, `style.css`, `app.js`, `questions.js`, `.nojekyll` (plus `src/`, `src_teljes/`, `build.py` and this README if you want to edit questions later).
   - In the browser: **Add file → Upload files**, drag everything in, then **Commit changes**.
   - Or with git:
     ```
     git init
     git add .
     git commit -m "Sportpedagógia kvíz"
     git branch -M main
     git remote add origin https://github.com/<user>/sportpedagogia-quiz.git
     git push -u origin main
     ```
3. In the repository go to **Settings → Pages**, set *Source* to **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
4. After a minute the site is live at `https://<user>.github.io/sportpedagogia-quiz/`.

You can also just double-click `index.html` to use it offline.

## Editing or adding questions

The questions live in plain text files: `src/` holds the *Kurzusanyagok* set and `src_teljes/` the *Teljes tananyag PDF* set. Edit them, then run `python build.py`. That regenerates `questions.js` and reports any formatting mistakes with the file and line number.

```
@topic Topic name
TF+ A true statement.
TF- A false statement.
SC Single-choice question?
* correct answer
- wrong answer
- wrong answer
MC Multiple-choice question?
* correct
* also correct
- wrong
FILL A sentence with [correct|wrong|wrong] blanks, as many as [needed|wanted].
> Optional note shown after answering the question above.
```

The answer options are shuffled every time the quiz runs. In a `FILL` blank the first option is the correct one.
