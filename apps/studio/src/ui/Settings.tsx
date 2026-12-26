import { useState } from "react";
import type { Classroom } from "../live/classroom";
import { desktop, settings } from "../live/settings";
import { Drawer } from "./Drawer";
import { pill } from "./Icon";

export function Settings({ room, onClose }: { room: Classroom; onClose: () => void }) {
  const [own, setOwn] = useState(settings.hasOwnKey);
  const [failed, setFailed] = useState(false);
  const save = async (form: HTMLFormElement) => {
    const key = String(new FormData(form).get("key") ?? "");
    if (!key.trim()) return;
    await settings.setKey(key);
    form.reset();
    setOwn(settings.hasOwnKey);
    setFailed(!settings.hasOwnKey);
    room.bulbul.close();
    room.set({ notice: null });
  };
  const field = "h-12 min-w-0 flex-1 rounded-full border-[1.5px] border-line bg-transparent px-5 text-[17px] outline-none placeholder:text-ink-2 focus:border-ink-2";
  return (
    <Drawer label="Settings" onClose={onClose}>
      <div className="min-h-0 flex-1 overflow-y-auto px-7 pt-6 pb-8 text-[17px] leading-[1.6] max-sm:px-5">
        <h2 className="pr-12 text-[29px] leading-[1.15] font-semibold">Settings</h2>
        <h3 className="mt-7 text-[19px] font-semibold">Your Sarvam key</h3>
        <p className="mt-1 text-ink-2">
          {own ? `Your own key is in use. ${desktop ? "Windows keeps it encrypted on this computer." : "It is kept in this browser and sent only to Sarvam."}`
            : `${desktop ? "Eklavya needs a key from Sarvam to teach." : "Without a key you have a few free lessons a day."} You get one with free credit at Sarvam.`}
        </p>
        {!own && <a href="https://dashboard.sarvam.ai" target="_blank" rel="noreferrer" className="mt-1 inline-block border-b-[1.5px] border-line font-medium hover:border-peacock">Get a key</a>}
        <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); void save(e.currentTarget); }}>
          <input name="key" type="password" autoComplete="off" spellCheck={false} aria-label="Sarvam key" placeholder={own ? "Replace the key" : "Paste your key"} className={field} />
          <button type="submit" className={`${pill} !h-12`}>Save</button>
        </form>
        {failed && <p role="alert" className="mt-2 text-sindoor">Windows could not store the key.</p>}
        {own && <button type="button" className="mt-3 border-b-[1.5px] border-line text-ink-2 hover:text-ink" onClick={() => void settings.setKey("").then(() => { setOwn(false); room.bulbul.close(); })}>Remove the key</button>}

        <h3 className="mt-9 text-[19px] font-semibold">Web search</h3>
        <p className="mt-1 text-ink-2">Works without a key, through Exa and Wikipedia. With an own Exa key you are not slowed down when many people search.</p>
        <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); settings.setExaKey(String(new FormData(e.currentTarget).get("exa") ?? "")); e.currentTarget.reset(); setOwn(settings.hasOwnKey); }}>
          <input name="exa" type="password" autoComplete="off" spellCheck={false} aria-label="Exa key" placeholder={settings.exaKey ? "Key is saved. Empty removes it" : "Exa key, if you have one"} className={field} />
          <button type="submit" className={`${pill} !h-12`}>Save</button>
        </form>

        <h3 className="mt-9 text-[19px] font-semibold">Keys on your keyboard</h3>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5">
          {[["Space, held", "Talk while you hold it"], ["Escape", "The teacher stops"], ["Any letter", "Start typing"], ["Ctrl + Z", "Take back a pen line"], ["Ctrl + .", "Show delays and cost"]].map(([k, v]) => (
            <div key={k} className="contents"><dt className="font-medium">{k}</dt><dd className="text-ink-2">{v}</dd></div>
          ))}
        </dl>

        <h3 className="mt-9 text-[19px] font-semibold">Where your things are</h3>
        <p className="mt-1 text-ink-2">Lessons, files and notes stay on this device. What you say, type and upload goes to Sarvam to be answered, and search words go to the search service. Nobody counts or watches what you learn.</p>
      </div>
    </Drawer>
  );
}
