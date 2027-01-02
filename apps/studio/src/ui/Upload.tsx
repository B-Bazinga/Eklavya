import { Cancel01Icon, CheckmarkCircle02Icon, CloudUploadIcon, Doc01Icon, File02Icon, Image02Icon, Pdf01Icon, Ppt01Icon, Txt01Icon, Xls01Icon } from "@hugeicons/core-free-icons";
import { useState, type DragEvent } from "react";
import type { RoomState } from "../live/classroom";
import { settings } from "../live/settings";
import { Icon, IconButton, strong } from "./Icon";

export const FILES = ".pdf,.docx,.docm,.dotx,.xlsx,.xlsm,.pptx,.pptm,.ppsx,.odt,.ods,.odp,.epub,.rtf,.doc,.xls,.ppt,image/*,text/*,.txt,.md,.markdown,.csv,.tsv,.html,.htm,.json,.ipynb,.xml,.yaml,.yml,.tex,.log,.srt,.vtt,.py,.js,.ts,.java,.c,.cpp,.h,.cs,.go,.rs,.sql,.r";
export const kindOf = (name: string) => (/\.pdf$/i.test(name) ? Pdf01Icon : /\.(docx?|docm|dotx|odt|rtf)$/i.test(name) ? Doc01Icon : /\.(xlsx?|xlsm|ods|csv|tsv)$/i.test(name) ? Xls01Icon : /\.(pptx?|pptm|ppsx|odp)$/i.test(name) ? Ppt01Icon
  : /\.(png|jpe?g|jfif|webp|gif|bmp|avif|heic|heif|tiff?)$/i.test(name) || !/\./.test(name) ? Image02Icon : /\.(txt|md|markdown)$/i.test(name) ? Txt01Icon : File02Icon);
const KINDS = [[Pdf01Icon, "PDF"], [Doc01Icon, "Word"], [Xls01Icon, "Excel"], [Ppt01Icon, "PowerPoint"], [Image02Icon, "Photo"], [Txt01Icon, "Text"]] as const;

/** Where a file is put: click it, or let something fall on it. */
export function DropZone({ onChoose, onFiles, large }: { onChoose: () => void; onFiles: (files: FileList) => void; large?: boolean }) {
  const [over, setOver] = useState(false);
  const on = {
    onDragOver: (e: DragEvent) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } },
    onDragLeave: () => setOver(false),
    onDrop: (e: DragEvent) => { e.preventDefault(); e.stopPropagation(); setOver(false); onFiles(e.dataTransfer.files); },
  };
  const edge = `group w-full border-2 border-dashed transition-colors duration-150 ${over ? "border-peacock bg-peacock/10" : "border-line bg-raised hover:border-ink-2"}`;
  if (!large) return (
    <button type="button" onClick={onChoose} {...on} className={`${edge} flex min-h-17 items-center gap-4 rounded-3xl px-4 py-2.5 text-left`}>
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-peacock/12 text-peacock transition-transform duration-200 group-hover:-translate-y-0.5"><Icon icon={CloudUploadIcon} size={24} /></span>
      <span className="min-w-0 flex-1"><span className="block text-[17px] leading-[1.35] font-medium">Upload a document or a photo</span><span className="block text-[15px] leading-[1.4] text-ink-2 max-sm:hidden">Drop it here or click. I will teach you from it.</span></span>
      <span aria-hidden className="flex shrink-0 gap-2 text-ink-2 max-md:hidden">{KINDS.map(([icon, name]) => <Icon key={name} icon={icon} size={24} />)}</span>
    </button>
  );
  return (
    <div {...on} className={`${edge} flex flex-col items-center rounded-[2rem] px-6 py-11 text-center`}>
      <span className="grid size-18 place-items-center rounded-full bg-peacock/12 text-peacock transition-transform duration-200 group-hover:-translate-y-1"><Icon icon={CloudUploadIcon} size={38} /></span>
      <p className="mt-5 text-[22px] leading-[1.3] font-semibold">Drop a document or a photo here</p>
      <p className="mt-1.5 text-[17px] text-ink-2">It stays on this device, so you can learn from it again.</p>
      <button type="button" className={`${strong} mt-6`} onClick={onChoose}>Choose a file</button>
      <ul className="mt-7 flex flex-wrap justify-center gap-x-7 gap-y-2 text-[15px] text-ink-2">{KINDS.map(([icon, name]) => <li key={name} className="flex items-center gap-2"><Icon icon={icon} size={21} />{name === "PDF" ? `PDF, up to ${settings.mostPages} pages` : name}</li>)}</ul>
    </div>
  );
}

/** The file that is being read, or that the lesson is taught from. */
export function FileCard({ reading, material, onDrop, onTeach }: { reading: RoomState["reading"]; material: RoomState["material"]; onDrop: () => void; onTeach?: (() => void) | undefined }) {
  const name = reading?.name ?? material?.name;
  if (!name) return null;
  const part = reading?.all ? reading.done / reading.all : null;
  return (
    <div role="status" className="flex w-full items-center gap-3.5 rounded-3xl border-[1.5px] border-line bg-raised py-2.5 pr-2 pl-4 text-left">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-peacock/12 text-peacock"><Icon icon={kindOf(name)} size={25} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[17px] leading-[1.35] font-medium">{name}</span>
        {reading ? (
          <>
            <span className="block text-[15px] leading-[1.4] text-ink-2">{part === null ? "Opening it" : `Reading page ${Math.min(reading.all, reading.done + 1)} of ${reading.all}`}. You can ask already.</span>
            <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-line"><span className={`block h-full rounded-full bg-peacock transition-[width] duration-500 ${part === null ? "w-1/5 animate-pulse" : ""}`} style={part === null ? undefined : { width: `${Math.max(6, part * 100)}%` }} /></span>
          </>
        ) : <span className="flex items-center gap-1.5 text-[15px] leading-[1.4] text-ink-2"><span className="text-leaf"><Icon icon={CheckmarkCircle02Icon} size={17} /></span>{material!.pages} {material!.pages === 1 ? "page" : "pages"} read</span>}
      </span>
      {onTeach && <button type="button" className={`${strong} shrink-0`} onClick={onTeach}>Teach me this</button>}
      <IconButton icon={Cancel01Icon} label="Remove the file" onClick={onDrop} />
    </div>
  );
}
