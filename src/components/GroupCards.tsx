import { useEffect, useState } from "react";
import { fileNameFromPath, readMarkdown } from "../lib/openMarkdown";
import { extractDocTitle } from "../lib/parseDocMeta";
import { DocPagePreview } from "./DocPagePreview";
import { DocIcon } from "./icons";
import "./GroupCards.css";

export type GroupCardInfo = {
  path: string;
  title: string;
  content: string | null;
};

type GroupCardsViewProps = {
  groupName: string;
  paths: string[];
  activePath: string | null;
  onOpen: (path: string) => void;
  onBack: () => void;
};

async function loadCard(path: string): Promise<GroupCardInfo> {
  try {
    const content = await readMarkdown(path);
    return {
      path,
      title: extractDocTitle(content, fileNameFromPath(path)),
      content,
    };
  } catch {
    return {
      path,
      title: fileNameFromPath(path),
      content: null,
    };
  }
}

export function GroupCardsView({
  groupName,
  paths,
  activePath,
  onOpen,
  onBack,
}: GroupCardsViewProps) {
  const [cards, setCards] = useState<GroupCardInfo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void Promise.all(paths.map(loadCard)).then((next) => {
      if (!cancelled) {
        setCards(next);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [paths]);

  return (
    <section className="group-cards pane">
      <header className="group-cards-header">
        <button type="button" className="group-cards-back" onClick={onBack}>
          ← Groups
        </button>
        <div className="group-cards-title-wrap">
          <h2>{groupName}</h2>
          <span>
            {paths.length} document{paths.length === 1 ? "" : "s"}
          </span>
        </div>
      </header>

      {loading ? (
        <p className="group-cards-status">Loading previews…</p>
      ) : paths.length === 0 ? (
        <p className="group-cards-status">This group has no documents yet.</p>
      ) : (
        <div className="group-cards-grid">
          {cards.map((card) => {
            const active = card.path === activePath;
            return (
              <button
                key={card.path}
                type="button"
                className={active ? "group-card active" : "group-card"}
                onClick={() => onOpen(card.path)}
                title={card.path}
              >
                <div className="group-card-thumb">
                  {card.content ? (
                    <DocPagePreview content={card.content} filePath={card.path} />
                  ) : (
                    <div className="group-card-fallback">
                      <DocIcon />
                      <span>{fileNameFromPath(card.path)}</span>
                    </div>
                  )}
                </div>
                <div className="group-card-meta">
                  <span className="group-card-name">{card.title}</span>
                  <span className="group-card-file">
                    <DocIcon className="group-card-file-icon" />
                    {fileNameFromPath(card.path)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
