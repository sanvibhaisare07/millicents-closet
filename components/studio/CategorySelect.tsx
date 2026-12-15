import { garmentCategories } from "@/lib/studio/outfits";
import { isGarmentCategory } from "@/lib/studio/wardrobe-contract";

export default function CategorySelect({ value, onChange, placeholder = "Choose a category", required }: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <select value={value} required={required} onChange={(event) => {
      if (isGarmentCategory(event.target.value) || event.target.value === "") onChange(event.target.value);
    }}>
      <option value="">{placeholder}</option>
      {garmentCategories.map((category) => (
        <option key={category} value={category}>{category === "Dresses" ? "Dresses / One-piece" : category}</option>
      ))}
    </select>
  );
}
