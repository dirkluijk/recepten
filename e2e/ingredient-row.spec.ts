import { expect, test } from "@playwright/test";

// The editor needs a login, so this checks the ingredient row CSS on a public page with the
// real stylesheet, using the longest unit from the units list.
test("the ingredient row shows the longest unit and a four digit amount in full", async ({
  page,
  request,
}) => {
  const units = (await (await request.get("/api/units")).json()) as {
    name: string;
    plural: string;
  }[];
  const longest = units
    .flatMap((unit) => [unit.name, unit.plural])
    .reduce((a, b) => (b.length > a.length ? b : a), "gram");

  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    const fits = await page.evaluate((unit) => {
      const main = document.createElement("main");
      main.className = "editor";
      main.innerHTML = `<ul class="ingredient-editor"><li>
        <input class="input amount-input" value="1000">
        <input class="input unit-input" value="${unit}" list="units">
        <input class="input name-input" value="kipfilet">
        <input class="input note-input" value="">
        <button type="button" class="icon-button">x</button>
      </li></ul><datalist id="units"></datalist>`;
      document.body.replaceChildren(main);
      return [...main.querySelectorAll("input")].slice(0, 2).map((input) => ({
        value: input.value,
        fits: input.scrollWidth <= input.clientWidth,
      }));
    }, longest);
    expect(fits, `at ${width}px`).toEqual([
      { value: "1000", fits: true },
      { value: longest, fits: true },
    ]);
  }
});
