import type { GarmentCategory } from "../studio/outfits.ts";
import type { Aesthetic } from "./proportion.ts";
import type { ShapeInput } from "./shape.ts";

export const formalities=["lounge","very casual","casual","smart casual","business casual","semi-formal","formal","evening"] as const;
export type Formality=typeof formalities[number];
export const seasons=["spring","summer","autumn","winter","transitional","rainy","monsoon","unknown"] as const;
export type Season=typeof seasons[number];
export const coverageTypes=["no-midriff","covered-shoulders","long-sleeves","full-length"] as const;
export type Coverage=typeof coverageTypes[number];
export const comfortChoices=["loose","fitted","airy","long-sleeves","sleeveless","full-length","shorts",
  "movement","long-wear","travel","outdoors"] as const;
export type Comfort=typeof comfortChoices[number];

export interface StylePreferences {
  aesthetics?:readonly Aesthetic[];
  colours?:readonly string[];
  dislikedColours?:readonly string[];
  accent?:boolean;
  palette?:"neutral"|"colourful"|"any";
  patterns?:readonly string[];
  dislikedPatterns?:readonly string[];
  categories?:readonly GarmentCategory[];
  dislikedCategories?:readonly GarmentCategory[];
  subtypes?:readonly string[];
  dislikedSubtypes?:readonly string[];
  silhouettes?:readonly string[];
  lengths?:readonly string[];
  rises?:readonly string[];
  sleeves?:readonly string[];
  necklines?:readonly string[];
  layering?:"minimal"|"additional"|"any";
  formality?:readonly Formality[];
  comfort?:readonly Comfort[];
  coverage?:readonly Coverage[];
  comfortC?:readonly [number,number];
}
export interface Constraints {
  requiredIds?:readonly string[];
  excludedIds?:readonly string[];
  requiredCategories?:readonly GarmentCategory[];
  excludedCategories?:readonly GarmentCategory[];
  requiredSubtypes?:readonly string[];
  excludedSubtypes?:readonly string[];
  excludedColours?:readonly string[];
  excludedPatterns?:readonly string[];
  coverage?:readonly Coverage[];
  noSleeveless?:boolean;
  noCrops?:boolean;
  requiredAesthetics?:readonly Aesthetic[];
  requiredSeasons?:readonly Season[];
}
export interface StyleProfile {version:1; preferences:StylePreferences; constraints:Constraints}
export interface Weather {
  temperatureC?:number;
  feelsLikeC?:number;
  humidityPercent?:number;
  rain?:boolean;
  windKph?:number;
  conditions?:"hot"|"mild"|"cool"|"cold";
}
export interface WeatherProvider { read():Promise<Weather|undefined> }
export function fixedWeather(weather?:Weather):WeatherProvider {
  const copy=weather && {...weather};
  return {async read(){return copy && {...copy};}};
}

export type Setting="indoors"|"outdoors"|"air-conditioned"|"mixed";
export type Activity="study"|"social"|"work"|"walking"|"travel"|"dancing"|"rest"|"outdoors";
export interface Occasion {
  name:string;
  range:readonly [Formality,Formality];
  activity:Activity;
  aesthetics?:readonly Aesthetic[];
}
export interface StylingRequest {
  occasion?:string|Occasion;
  activity?:Activity;
  aesthetics?:readonly Aesthetic[];
  formality?:Formality|"more formal";
  time?: "morning"|"afternoon"|"evening"|"night";
  setting?:Setting;
  season?:Season;
  weather?:Weather;
  activityLevel?:"low"|"moderate"|"high";
  preferences?:StylePreferences;
  constraints?:Constraints;
  /** Optional complete inventory for availability checks only. */
  inventory?:readonly ShapeInput[];
}

// Future feedback is separate from explicit settings. Nothing records these events.
export interface StyleFeedback {
  kind:"like"|"dislike"|"save"|"reject"|"select"|"edit"|"correction";
  garmentIds:readonly string[];
  aesthetics?:readonly Aesthetic[];
  source:"explicit"|"observed";
}
