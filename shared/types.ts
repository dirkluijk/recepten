export interface Chapter {
  id: number;
  slug: string;
  name: string;
  color: string;
  position: number;
  recipeCount: number;
}

export interface Label {
  id: number;
  slug: string;
  name: string;
  icon: string;
  position: number;
  /** Whether recipes can have this label as "mogelijk" (vegan mogelijk). */
  allowsPossible: boolean;
}

export interface RecipeLabel {
  slug: string;
  possible: boolean;
}

/** A range when max is set, a single amount otherwise. */
export interface Amount {
  min: number;
  max: number | null;
}

export interface Ingredient {
  amount: Amount | null;
  unit: string | null;
  name: string;
  note: string | null;
}

export interface IngredientGroup {
  name: string | null;
  ingredients: Ingredient[];
}

export interface Servings {
  min: number;
  max: number | null;
}

export interface Recipe {
  id: number;
  slug: string;
  title: string;
  chapter: string;
  number: number | null;
  countryCode: string | null;
  servings: Servings | null;
  labels: RecipeLabel[];
  ingredientGroups: IngredientGroup[];
  steps: string[];
  note: string | null;
  photoKey: string | null;
  updatedAt: string;
}

export type RecipeInput = Omit<Recipe, "id" | "updatedAt">;
