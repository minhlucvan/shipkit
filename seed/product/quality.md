# Quality: {{title}}

<!-- template: the team replaces this file in the first /design, for this product; the owner reviews it with the preview -->

How we know {{title}} is actually good: who plays it hardest, how they use it, and what each score means. The
player (the judge) follows this file on every build and scores each dimension from 1 to 10. The bar is
`team/config.json` "quality.bar", the owner's. Dimensions are added or sharpened, never dropped or softened
without the owner (`./kit floor` flags it).

## The hardest user

Who uses this product hardest and forgives least: what they already use every day, what they expect without
being told, what makes them quit in the first minute.

## Method

How the player uses it for real, every round: the devices and screen sizes, how long, with how much data, the
first-time run and the returning run, and the abuse (reload, back, offline, slow network, wrong input, the edges).

## Dimensions

| Dimension | 10 looks like | How the player tests it |
|---|---|---|
| task | a first-time user finishes the real job with no hints, as fast as the best product like it | do the job cold, timed |
| feel | every action answers at once, with motion and feedback; no jank | use it quickly on a phone and a laptop |
| look | the picked direction (product/taste/), finished: no placeholder, no default UI | compare to the references, screen by screen |
| clarity | what to do next is obvious without reading | note every hesitation |
| delight | the user wants to come back | would you use it again tomorrow, and why |
| robustness | nothing breaks: reload, back, phone, offline, wrong input | try to break it |
