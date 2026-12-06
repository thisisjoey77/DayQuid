"use client";

import { useLedger, type Tag } from "@/lib/store";
import { LabelPicker } from "./LabelPicker";
import { OptionSelect } from "./OptionSelect";

export function TagSelect({
  value,
  onChange,
  tags,
  placeholder,
  label,
  emptyLabel,
}: {
  value: string | null;
  onChange: (id: string) => void;
  tags: Tag[];
  placeholder: string;
  label: string;
  emptyLabel?: string;
}) {
  const options = tags.filter((tag) => !tag.archived || tag.id === value)
    .map((tag) => ({ id: tag.id, label: tag.name, tag }));
  return <OptionSelect label={label} options={[{ id: "", label: emptyLabel ?? "None", muted: true }, ...options]}
    placeholder={placeholder} value={value || (emptyLabel ? value : null)} onChange={onChange} />;
}

export function ContextSelect({
  value,
  onChange,
  tags,
  placeholder = "Tags (optional)",
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  tags: Tag[];
  placeholder?: string;
}) {
  const { addTag } = useLedger();
  return <LabelPicker label="Tags" placeholder={placeholder} tags={tags} value={value} onChange={onChange}
    onCreate={(name) => addTag("context", name)} closeOnPick />;
}
