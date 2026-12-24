import { useState } from "react";
import { FileText, Image as ImageIcon, Plus, Trash2, Upload } from "lucide-react";
import { Alert, Badge, Button, Card, CardBody, Input, Textarea } from "../../components/ui";
import type { IntakeLabelSet } from "../../content/intake.en";
import {
  type ConsultationFileMeta,
  type IntakeDetailsData,
  deleteIntakeFile,
  uploadIntakeFile,
} from "../../lib/api";

export async function compressImageIfNeeded(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || typeof document === "undefined") {
    return file;
  }
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxSide = 1600;
      let { width, height } = img;
      if (width > maxSide || height > maxSide) {
        if (width >= height) {
          height = Math.round((height * maxSide) / width);
          width = maxSide;
        } else {
          width = Math.round((width * maxSide) / height);
          height = maxSide;
        }
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => resolve(blob ?? file),
        "image/jpeg",
        0.8
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

function ChipButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-small font-medium transition-colors cursor-pointer ${
        active
          ? "border-brand-600 bg-brand-50 text-brand-800 ring-1 ring-brand-600"
          : "border-ink-200 bg-white text-ink-800 hover:border-brand-300"
      }`}
    >
      {children}
    </button>
  );
}

export function AboutYouStep({
  labels,
  value,
  onChange,
}: {
  labels: IntakeLabelSet;
  value: NonNullable<IntakeDetailsData["about_you"]>;
  onChange: (next: NonNullable<IntakeDetailsData["about_you"]>) => void;
}) {
  return (
    <div className="space-y-5">
      <Input
        label="Preferred name (optional — what should the doctor call you?)"
        value={value.preferred_name ?? ""}
        onChange={(e) => onChange({ ...value, preferred_name: e.target.value || null })}
        placeholder="Leave blank if you prefer not to give a name"
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Age in years (0–120, optional)"
          type="number"
          min={0}
          max={120}
          value={value.age_years ?? ""}
          onChange={(e) =>
            onChange({
              ...value,
              age_years: e.target.value === "" ? null : Number(e.target.value),
            })
          }
          placeholder="e.g. 35"
        />

        <fieldset className="space-y-2">
          <legend className="text-small font-medium text-ink-800">Or choose age group</legend>
          <div className="flex flex-wrap gap-2">
            {[
              ["child_0_12", "0–12"],
              ["teen_13_17", "13–17"],
              ["adult_18_44", "18–44"],
              ["middle_45_64", "45–64"],
              ["senior_65_plus", "65+"],
              ["prefer_not_to_say", labels.preferNotToSay],
            ].map(([k, lbl]) => (
              <ChipButton
                key={k}
                active={value.age_group === k}
                onClick={() => onChange({ ...value, age_group: k })}
              >
                {lbl}
              </ChipButton>
            ))}
          </div>
        </fieldset>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-small font-medium text-ink-800">Sex</legend>
        <div className="flex flex-wrap gap-2">
          {[
            ["female", "Female"],
            ["male", "Male"],
            ["other", "Other"],
            ["prefer_not_to_say", labels.preferNotToSay],
          ].map(([k, lbl]) => (
            <ChipButton
              key={k}
              active={value.sex === k}
              onClick={() => onChange({ ...value, sex: k })}
            >
              {lbl}
            </ChipButton>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Weight (kg, optional)"
          type="number"
          min={1}
          max={350}
          value={value.weight_kg ?? ""}
          onChange={(e) =>
            onChange({
              ...value,
              weight_kg: e.target.value === "" ? null : Number(e.target.value),
            })
          }
          placeholder="I do not know"
        />
        <Input
          label="Height (cm, optional)"
          type="number"
          min={30}
          max={260}
          value={value.height_cm ?? ""}
          onChange={(e) =>
            onChange({
              ...value,
              height_cm: e.target.value === "" ? null : Number(e.target.value),
            })
          }
          placeholder="I do not know"
        />
      </div>

      <div className="rounded-2xl border border-ink-200 bg-ink-50/50 p-4 space-y-3">
        <label className="flex items-start gap-3 text-small font-medium text-ink-800 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(value.callback_consent)}
            onChange={(e) =>
              onChange({
                ...value,
                callback_consent: e.target.checked,
                callback_phone: e.target.checked ? value.callback_phone : null,
              })
            }
            className="mt-1 h-4 w-4 rounded border-ink-300 text-brand-600"
          />
          <span>Doctor may call me (optional — shown only to the doctor who claims your case)</span>
        </label>
        {value.callback_consent && (
          <Input
            label="10-digit Indian mobile number"
            type="tel"
            value={value.callback_phone ?? ""}
            onChange={(e) => onChange({ ...value, callback_phone: e.target.value || null })}
            placeholder="9876543210"
          />
        )}
      </div>
    </div>
  );
}

export function ProblemDetailsStep({
  labels,
  value,
  onChange,
}: {
  labels: IntakeLabelSet;
  value: NonNullable<IntakeDetailsData["problem_details"]>;
  onChange: (next: NonNullable<IntakeDetailsData["problem_details"]>) => void;
}) {
  const yesNoNotSure = [
    ["yes", "Yes"],
    ["no", "No"],
    ["not_sure", labels.notSure],
  ];

  return (
    <div className="space-y-5">
      <fieldset className="space-y-2">
        <legend className="text-small font-medium text-ink-800">How did it start?</legend>
        <div className="flex flex-wrap gap-2">
          {[
            ["suddenly", "Suddenly"],
            ["slowly", "Slowly"],
            ["not_sure", labels.notSure],
          ].map(([k, lbl]) => (
            <ChipButton
              key={k}
              active={value.onset === k}
              onClick={() => onChange({ ...value, onset: k })}
            >
              {lbl}
            </ChipButton>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-small font-medium text-ink-800">How is it changing?</legend>
        <div className="flex flex-wrap gap-2">
          {[
            ["better", "Getting better"],
            ["same", "About the same"],
            ["worse", "Getting worse"],
            ["comes_and_goes", "Comes and goes"],
            ["not_sure", labels.notSure],
          ].map(([k, lbl]) => (
            <ChipButton
              key={k}
              active={value.course === k}
              onClick={() => onChange({ ...value, course: k })}
            >
              {lbl}
            </ChipButton>
          ))}
        </div>
      </fieldset>

      <Textarea
        label="What makes it better or worse? (optional)"
        value={value.triggers_relief ?? ""}
        onChange={(e) => onChange({ ...value, triggers_relief: e.target.value || null })}
        rows={2}
        placeholder="e.g. worse after food, better with rest"
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <fieldset className="space-y-2">
          <legend className="text-small font-medium text-ink-800">Similar problem before?</legend>
          <div className="flex flex-wrap gap-2">
            {yesNoNotSure.map(([k, lbl]) => (
              <ChipButton
                key={k}
                active={value.similar_before === k}
                onClick={() => onChange({ ...value, similar_before: k })}
              >
                {lbl}
              </ChipButton>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-small font-medium text-ink-800">Recent injury or fall?</legend>
          <div className="flex flex-wrap gap-2">
            {yesNoNotSure.map(([k, lbl]) => (
              <ChipButton
                key={k}
                active={value.recent_injury === k}
                onClick={() => onChange({ ...value, recent_injury: k })}
              >
                {lbl}
              </ChipButton>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-small font-medium text-ink-800">Anyone at home with same problem?</legend>
          <div className="flex flex-wrap gap-2">
            {yesNoNotSure.map(([k, lbl]) => (
              <ChipButton
                key={k}
                active={value.home_contacts_ill === k}
                onClick={() => onChange({ ...value, home_contacts_ill: k })}
              >
                {lbl}
              </ChipButton>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-small font-medium text-ink-800">Did you measure fever?</legend>
          <div className="flex flex-wrap gap-2">
            {yesNoNotSure.map(([k, lbl]) => (
              <ChipButton
                key={k}
                active={value.fever_measured === k}
                onClick={() => onChange({ ...value, fever_measured: k })}
              >
                {lbl}
              </ChipButton>
            ))}
          </div>
        </fieldset>
      </div>
    </div>
  );
}

export function HealthHistoryStep({
  labels,
  value,
  sex,
  ageYears,
  onChange,
}: {
  labels: IntakeLabelSet;
  value: NonNullable<IntakeDetailsData["health_history"]>;
  sex?: string | null;
  ageYears?: number | null;
  onChange: (next: NonNullable<IntakeDetailsData["health_history"]>) => void;
}) {
  const showPregnancy =
    sex === "female" && (ageYears === null || ageYears === undefined || (ageYears >= 12 && ageYears <= 55));

  const toggleCondition = (key: string) => {
    const cur = value.conditions ?? [];
    const next = cur.includes(key) ? cur.filter((c) => c !== key) : [...cur, key];
    onChange({
      ...value,
      conditions_status: next.length > 0 ? "selected" : null,
      conditions: next,
    });
  };

  const toggleFamily = (key: string) => {
    const cur = value.family_history ?? [];
    const next = cur.includes(key) ? cur.filter((c) => c !== key) : [...cur, key];
    onChange({
      ...value,
      family_history_status: next.length > 0 ? "selected" : null,
      family_history: next,
    });
  };

  return (
    <div className="space-y-6">
      <fieldset className="space-y-2">
        <legend className="text-small font-medium text-ink-800">
          Existing health conditions (tap all that apply)
        </legend>
        <div className="flex flex-wrap gap-2">
          <ChipButton
            active={value.conditions_status === "none"}
            onClick={() => onChange({ ...value, conditions_status: "none", conditions: [] })}
          >
            None
          </ChipButton>
          <ChipButton
            active={value.conditions_status === "not_sure"}
            onClick={() => onChange({ ...value, conditions_status: "not_sure", conditions: [] })}
          >
            {labels.notSure}
          </ChipButton>
          {labels.conditions.map((c) => (
            <ChipButton
              key={c.key}
              active={(value.conditions ?? []).includes(c.key)}
              onClick={() => toggleCondition(c.key)}
            >
              {c.label}
            </ChipButton>
          ))}
        </div>
        <Input
          label="Other condition (optional)"
          value={value.conditions_other ?? ""}
          onChange={(e) => onChange({ ...value, conditions_other: e.target.value || null })}
          placeholder="Type if not listed above"
        />
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-small font-medium text-ink-800">Past surgeries or hospital stays?</legend>
        <div className="flex flex-wrap gap-2">
          {[
            ["yes", "Yes"],
            ["no", "No"],
            ["not_sure", labels.notSure],
          ].map(([k, lbl]) => (
            <ChipButton
              key={k}
              active={value.past_surgeries === k}
              onClick={() => onChange({ ...value, past_surgeries: k })}
            >
              {lbl}
            </ChipButton>
          ))}
        </div>
        {value.past_surgeries === "yes" && (
          <Input
            label="Details (optional)"
            value={value.past_surgeries_text ?? ""}
            onChange={(e) => onChange({ ...value, past_surgeries_text: e.target.value || null })}
            placeholder="e.g. appendix surgery 2022"
          />
        )}
      </fieldset>

      {showPregnancy && (
        <fieldset className="space-y-2">
          <legend className="text-small font-medium text-ink-800">Pregnancy or breastfeeding</legend>
          <div className="flex flex-wrap gap-2">
            {[
              ["pregnant", "Pregnant"],
              ["breastfeeding", "Breastfeeding"],
              ["neither", "Neither"],
              ["prefer_not_to_say", labels.preferNotToSay],
            ].map(([k, lbl]) => (
              <ChipButton
                key={k}
                active={value.pregnancy_status === k}
                onClick={() => onChange({ ...value, pregnancy_status: k })}
              >
                {lbl}
              </ChipButton>
            ))}
          </div>
        </fieldset>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <fieldset className="space-y-2">
          <legend className="text-small font-medium text-ink-800">Tobacco</legend>
          <div className="flex flex-wrap gap-2">
            {[
              ["never", "Never"],
              ["smoke", "Smoke"],
              ["chew", "Chew"],
              ["past", "Past"],
              ["prefer_not_to_say", labels.preferNotToSay],
            ].map(([k, lbl]) => (
              <ChipButton
                key={k}
                active={value.tobacco === k}
                onClick={() => onChange({ ...value, tobacco: k })}
              >
                {lbl}
              </ChipButton>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-small font-medium text-ink-800">Alcohol</legend>
          <div className="flex flex-wrap gap-2">
            {[
              ["never", "Never"],
              ["sometimes", "Sometimes"],
              ["regular", "Regular"],
              ["prefer_not_to_say", labels.preferNotToSay],
            ].map(([k, lbl]) => (
              <ChipButton
                key={k}
                active={value.alcohol === k}
                onClick={() => onChange({ ...value, alcohol: k })}
              >
                {lbl}
              </ChipButton>
            ))}
          </div>
        </fieldset>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-small font-medium text-ink-800">Family history</legend>
        <div className="flex flex-wrap gap-2">
          <ChipButton
            active={value.family_history_status === "none"}
            onClick={() => onChange({ ...value, family_history_status: "none", family_history: [], family_history_other: null })}
          >
            None
          </ChipButton>
          <ChipButton
            active={value.family_history_status === "not_sure"}
            onClick={() => onChange({ ...value, family_history_status: "not_sure", family_history: [], family_history_other: null })}
          >
            {labels.notSure}
          </ChipButton>
          {labels.familyConditions.map((c) => (
            <ChipButton
              key={c.key}
              active={(value.family_history ?? []).includes(c.key)}
              onClick={() => toggleFamily(c.key)}
            >
              {c.label}
            </ChipButton>
          ))}
        </div>
        <Input
          label="Other family history (optional)"
          value={value.family_history_other ?? ""}
          onChange={(e) => onChange({ ...value, family_history_other: e.target.value || null })}
          placeholder="Type if not listed above"
        />
      </fieldset>
    </div>
  );
}

export function MedicinesAllergiesStep({
  labels,
  value,
  onChange,
}: {
  labels: IntakeLabelSet;
  value: NonNullable<IntakeDetailsData["medicines_allergies"]>;
  onChange: (next: NonNullable<IntakeDetailsData["medicines_allergies"]>) => void;
}) {
  const [medName, setMedName] = useState("");
  const [medDose, setMedDose] = useState("");
  const [medFreq, setMedFreq] = useState("once_daily");
  const [medKind, setMedKind] = useState("medicine");

  const [allergyKind, setAllergyKind] = useState("medicine");
  const [allergyWhat, setAllergyWhat] = useState("");
  const [allergyReaction, setAllergyReaction] = useState("rash");

  const addMedicine = () => {
    if (!medName.trim()) return;
    const list = value.medicines ?? [];
    if (list.length >= 10) return;
    onChange({
      ...value,
      medicines_status: "taking",
      medicines: [
        ...list,
        {
          name: medName.trim(),
          dose_text: medDose.trim() || null,
          frequency: medFreq,
          kind: medKind,
          still_taking: "yes",
        },
      ],
    });
    setMedName("");
    setMedDose("");
  };

  const addAllergy = () => {
    if (!allergyWhat.trim()) return;
    const list = value.allergies ?? [];
    if (list.length >= 10) return;
    onChange({
      ...value,
      allergies_status: "yes",
      allergies: [
        ...list,
        {
          kind: allergyKind,
          substance: allergyWhat.trim(),
          reaction: allergyReaction,
        },
      ],
    });
    setAllergyWhat("");
  };

  return (
    <div className="space-y-8">
      <fieldset className="space-y-3">
        <legend className="text-h4 font-semibold text-ink-900">Current medicines</legend>
        <div className="flex flex-wrap gap-2">
          {[
            ["none", "Not taking any"],
            ["taking", "Taking medicines"],
            ["not_sure", labels.notSure],
          ].map(([k, lbl]) => (
            <ChipButton
              key={k}
              active={value.medicines_status === k}
              onClick={() =>
                onChange({
                  ...value,
                  medicines_status: k,
                  medicines: k === "taking" ? value.medicines ?? [] : [],
                })
              }
            >
              {lbl}
            </ChipButton>
          ))}
        </div>

        {value.medicines_status === "taking" && (
          <Card>
            <CardBody className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <ChipButton active={medKind === "medicine"} onClick={() => setMedKind("medicine")}>
                  Medicine
                </ChipButton>
                <ChipButton
                  active={medKind === "herbal_supplement"}
                  onClick={() => setMedKind("herbal_supplement")}
                >
                  Herbal / home remedies / supplements
                </ChipButton>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Name (as you know it)"
                  value={medName}
                  onChange={(e) => setMedName(e.target.value)}
                  placeholder="e.g. Paracetamol or tablet name"
                />
                <Input
                  label="Strength or dose (optional)"
                  value={medDose}
                  onChange={(e) => setMedDose(e.target.value)}
                  placeholder="e.g. 500 mg"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  ["once_daily", "Once a day"],
                  ["twice_daily", "Twice"],
                  ["three_times_daily", "Three times"],
                  ["as_needed", "Only when needed"],
                  ["other", "Other"],
                ].map(([k, lbl]) => (
                  <ChipButton key={k} active={medFreq === k} onClick={() => setMedFreq(k)}>
                    {lbl}
                  </ChipButton>
                ))}
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={addMedicine}
                disabled={!medName.trim()}
                leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
              >
                Add medicine
              </Button>

              {(value.medicines ?? []).length > 0 && (
                <ul className="divide-y divide-ink-100 pt-2">
                  {(value.medicines ?? []).map((m, idx) => (
                    <li key={idx} className="flex items-center justify-between py-2 text-small">
                      <span>
                        <strong>{m.name}</strong> {m.dose_text ? `(${m.dose_text})` : ""} ·{" "}
                        {m.frequency?.replace(/_/g, " ")}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...value,
                            medicines: (value.medicines ?? []).filter((_, i) => i !== idx),
                          })
                        }
                        className="text-danger-700 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        )}
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-h4 font-semibold text-ink-900">Allergies</legend>
        <div className="flex flex-wrap gap-2">
          {[
            ["none", "None known"],
            ["yes", "Yes"],
            ["not_sure", labels.notSure],
          ].map(([k, lbl]) => (
            <ChipButton
              key={k}
              active={value.allergies_status === k}
              onClick={() =>
                onChange({
                  ...value,
                  allergies_status: k,
                  allergies: k === "yes" ? value.allergies ?? [] : [],
                })
              }
            >
              {lbl}
            </ChipButton>
          ))}
        </div>

        {value.allergies_status === "yes" && (
          <Card>
            <CardBody className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {[
                  ["medicine", "Medicine"],
                  ["food", "Food"],
                  ["dust_pollen", "Dust / pollen"],
                  ["other", "Other"],
                ].map(([k, lbl]) => (
                  <ChipButton key={k} active={allergyKind === k} onClick={() => setAllergyKind(k)}>
                    {lbl}
                  </ChipButton>
                ))}
              </div>
              <Input
                label="What causes the allergy?"
                value={allergyWhat}
                onChange={(e) => setAllergyWhat(e.target.value)}
                placeholder="e.g. Penicillin, peanuts"
              />
              <div className="flex flex-wrap gap-2">
                {[
                  ["rash", "Rash"],
                  ["swelling", "Swelling"],
                  ["breathing_trouble", "Breathing trouble"],
                  ["vomiting", "Vomiting"],
                  ["other", "Other"],
                  ["not_sure", labels.notSure],
                ].map(([k, lbl]) => (
                  <ChipButton
                    key={k}
                    active={allergyReaction === k}
                    onClick={() => setAllergyReaction(k)}
                  >
                    {lbl}
                  </ChipButton>
                ))}
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={addAllergy}
                disabled={!allergyWhat.trim()}
                leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
              >
                Add allergy
              </Button>

              {(value.allergies ?? []).length > 0 && (
                <ul className="divide-y divide-ink-100 pt-2">
                  {(value.allergies ?? []).map((a, idx) => (
                    <li key={idx} className="flex items-center justify-between py-2 text-small">
                      <span>
                        <strong>{a.substance}</strong> ({a.kind}) — {a.reaction?.replace(/_/g, " ")}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...value,
                            allergies: (value.allergies ?? []).filter((_, i) => i !== idx),
                          })
                        }
                        className="text-danger-700 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        )}
      </fieldset>
    </div>
  );
}

export function FilesAndReadingsStep({
  labels,
  files,
  onFilesChange,
  readings,
  onReadingsChange,
  onEnsureDraft,
}: {
  labels: IntakeLabelSet;
  files: ConsultationFileMeta[];
  onFilesChange: (next: ConsultationFileMeta[]) => void;
  readings: NonNullable<IntakeDetailsData["readings"]>;
  onReadingsChange: (next: NonNullable<IntakeDetailsData["readings"]>) => void;
  onEnsureDraft: () => Promise<void>;
}) {
  const [selectedKind, setSelectedKind] = useState("blood_test");
  const [docDate, setDocDate] = useState("");
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  // Typo confirmation state for out-of-range readings (never labels normal/high/low)
  const [pendingTypoField, setPendingTypoField] = useState<string | null>(null);

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadStatus("Compressing & uploading...");
    setIsUploading(true);
    try {
      await onEnsureDraft();
      const processed = await compressImageIfNeeded(file);
      if (processed.size > 3 * 1024 * 1024) {
        setUploadError("File is larger than 3 MB.");
        setUploadStatus(null);
        return;
      }
      const created = await uploadIntakeFile(processed, selectedKind, docDate.trim() || undefined);
      onFilesChange([...files, created]);
      setUploadStatus("File attached.");
      setDocDate("");
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed.");
      setUploadStatus(null);
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  };

  const handleDeleteFile = async (id: string) => {
    await deleteIntakeFile(id);
    onFilesChange(files.filter((f) => f.id !== id));
  };

  const checkRangeWarning = (field: string, val: number | null) => {
    if (val === null) return false;
    if (field === "pulse_bpm" && (val < 30 || val > 220)) return true;
    if (field === "spo2_percent" && (val < 50 || val > 100)) return true;
    if (field === "bp_systolic" && (val < 50 || val > 260)) return true;
    return false;
  };

  return (
    <div className="space-y-8">
      {/* Reports & Photos */}
      <div className="space-y-4">
        <h3 className="text-h4 font-semibold text-ink-900">
          Reports &amp; photos (optional, max 5 files, 3 MB each)
        </h3>
        <Alert variant="info">
          Only the doctor you are sent to can see these. They are not sent to any AI service. They
          are deleted after 72 hours.
        </Alert>

        <div className="flex flex-wrap gap-2">
          {labels.fileKinds.map((k) => (
            <ChipButton key={k.key} active={selectedKind === k.key} onClick={() => setSelectedKind(k.key)}>
              {k.label}
            </ChipButton>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
          <Input
            label="Report date (optional)"
            value={docDate}
            onChange={(e) => setDocDate(e.target.value)}
            placeholder="e.g. Dec 2026"
          />
          <label className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-brand-600 bg-brand-50 px-4 py-2 text-small font-semibold text-brand-800 hover:bg-brand-100 cursor-pointer">
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>{isUploading ? "Uploading..." : "Choose file or take photo"}</span>
            <input
              type="file"
              accept="image/*,application/pdf"
              capture="environment"
              onChange={(e) => void handleFilePick(e)}
              disabled={isUploading || files.length >= 5}
              className="sr-only"
            />
          </label>
        </div>

        <div aria-live="polite" className="text-small text-ink-700">
          {uploadStatus && <span>{uploadStatus}</span>}
          {uploadError && <span className="text-danger-700 font-medium">{uploadError}</span>}
        </div>

        {files.length > 0 && (
          <ul className="space-y-2">
            {files.map((f) => (
              <li
                key={f.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-ink-200 bg-white p-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {f.mime === "application/pdf" ? (
                    <FileText className="h-5 w-5 text-brand-600 shrink-0" aria-hidden="true" />
                  ) : (
                    <ImageIcon className="h-5 w-5 text-brand-600 shrink-0" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-small font-medium text-ink-900">{f.filename_safe}</p>
                    <p className="text-caption text-ink-500">
                      {f.kind.replace(/_/g, " ")} {f.doc_date_text ? `· ${f.doc_date_text}` : ""}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleDeleteFile(f.id)}
                  aria-label={`Remove ${f.filename_safe}`}
                >
                  <Trash2 className="h-4 w-4 text-danger-700" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Self-measured readings */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-h4 font-semibold text-ink-900">Readings you measured yourself (optional)</h3>
          <Badge variant="neutral">No automatic interpretation</Badge>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            ["today", "Today"],
            ["yesterday", "Yesterday"],
            ["earlier", "Earlier"],
            ["not_measured", "I did not measure"],
          ].map(([k, lbl]) => (
            <ChipButton
              key={k}
              active={readings.measured_when === k}
              onClick={() => onReadingsChange({ ...readings, measured_when: k })}
            >
              {lbl}
            </ChipButton>
          ))}
        </div>

        {readings.measured_when !== "not_measured" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Input
                label={`Temperature (${readings.temperature_unit ?? "F"})`}
                type="number"
                step="0.1"
                value={readings.temperature_value ?? ""}
                onChange={(e) =>
                  onReadingsChange({
                    ...readings,
                    temperature_unit: readings.temperature_unit ?? "F",
                    temperature_value: e.target.value === "" ? null : Number(e.target.value),
                  })
                }
                placeholder="e.g. 100.4"
              />
              <div className="flex gap-2">
                {(["F", "C"] as const).map((u) => (
                  <ChipButton
                    key={u}
                    active={(readings.temperature_unit ?? "F") === u}
                    onClick={() => onReadingsChange({ ...readings, temperature_unit: u })}
                  >
                    °{u}
                  </ChipButton>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <Input
                label="Pulse (beats/min)"
                type="number"
                value={readings.pulse_bpm ?? ""}
                onChange={(e) => {
                  const v = e.target.value === "" ? null : Number(e.target.value);
                  onReadingsChange({ ...readings, pulse_bpm: v });
                  if (checkRangeWarning("pulse_bpm", v)) setPendingTypoField("pulse_bpm");
                }}
                placeholder="e.g. 84"
              />
              {pendingTypoField === "pulse_bpm" && (
                <div className="flex items-center justify-between gap-2 text-caption text-amber-800 bg-amber-50 rounded-lg px-2.5 py-1">
                  <span>Please check this number</span>
                  <button
                    type="button"
                    onClick={() => setPendingTypoField(null)}
                    className="font-semibold underline cursor-pointer"
                  >
                    Keep
                  </button>
                </div>
              )}
            </div>

            <Input
              label="Blood pressure top (systolic mmHg)"
              type="number"
              value={readings.bp_systolic ?? ""}
              onChange={(e) =>
                onReadingsChange({
                  ...readings,
                  bp_systolic: e.target.value === "" ? null : Number(e.target.value),
                })
              }
              placeholder="e.g. 120"
            />
            <Input
              label="Blood pressure bottom (diastolic mmHg)"
              type="number"
              value={readings.bp_diastolic ?? ""}
              onChange={(e) =>
                onReadingsChange({
                  ...readings,
                  bp_diastolic: e.target.value === "" ? null : Number(e.target.value),
                })
              }
              placeholder="e.g. 80"
            />

            <Input
              label="Oxygen level (SpO2 %)"
              type="number"
              value={readings.spo2_percent ?? ""}
              onChange={(e) =>
                onReadingsChange({
                  ...readings,
                  spo2_percent: e.target.value === "" ? null : Number(e.target.value),
                })
              }
              placeholder="e.g. 98"
            />

            <div className="space-y-2">
              <Input
                label={`Blood sugar (${readings.sugar_unit === "mmol_l" ? "mmol/L" : "mg/dL"})`}
                type="number"
                step="0.1"
                value={readings.sugar_value ?? ""}
                onChange={(e) =>
                  onReadingsChange({
                    ...readings,
                    sugar_unit: readings.sugar_unit ?? "mg_dl",
                    sugar_value: e.target.value === "" ? null : Number(e.target.value),
                  })
                }
                placeholder="e.g. 110"
              />
              <div className="flex flex-wrap gap-2">
                {[
                  ["fasting", "Fasting"],
                  ["after_food", "After food"],
                  ["not_sure", labels.notSure],
                ].map(([k, lbl]) => (
                  <ChipButton
                    key={k}
                    active={readings.sugar_timing === k}
                    onClick={() => onReadingsChange({ ...readings, sugar_timing: k })}
                  >
                    {lbl}
                  </ChipButton>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
