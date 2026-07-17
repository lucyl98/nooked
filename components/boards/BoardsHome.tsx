"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { ACCENTS } from "@/lib/palette";
import Avatar from "@/components/ui/Avatar";
import GuestUpgradePrompt from "@/components/boards/GuestUpgradePrompt";

export type BoardSummary = {
  id: string;
  title: string;
  pinCount: number;
  thumbnailUrl: string | null;
  members: { id: string; display_name: string; color: string }[];
};

export default function BoardsHome({
  boards,
  userId,
  isGuest,
}: {
  boards: BoardSummary[];
  userId: string;
  isGuest: boolean;
}) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);

  async function createBoard() {
    const title = window.prompt("Name your new board ✨", "Untitled board");
    if (!title) return;
    setCreating(true);
    const supabase = createClient();
    // Generate the id client-side and insert WITHOUT .select() — a returning
    // select would be evaluated against the boards SELECT policy
    // (is_board_member), whose membership row only exists after the AFTER
    // INSERT trigger runs, which trips RLS. We already know the id, so just
    // navigate to it.
    const id = crypto.randomUUID();
    const { error } = await supabase
      .from("boards")
      .insert({ id, title, created_by: userId });
    setCreating(false);
    if (error) {
      alert(`Couldn't create the board: ${error.message}`);
      return;
    }
    router.push(`/b/${id}`);
  }

  async function signOut() {
    await createClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <main className="corkboard min-h-screen">
      <div className="mx-auto max-w-5xl px-6 py-8">
        {/* header */}
        <header className="mb-6 flex items-center justify-between">
          <h1 className="font-display text-3xl font-extrabold">
            📌 Nooked
          </h1>
          <button
            onClick={signOut}
            className="btn-pill bg-card px-4 py-1.5 text-sm"
          >
            sign out
          </button>
        </header>

        {isGuest && <GuestUpgradePrompt />}

        {/* board picker rail */}
        <div className="no-scrollbar mb-8 flex items-center gap-3 overflow-x-auto pb-2">
          {boards.map((b, i) => (
            <Link
              key={b.id}
              href={`/b/${b.id}`}
              title={b.title}
              className="pill flex h-14 w-14 shrink-0 items-center justify-center bg-card font-display text-xl font-bold transition-transform hover:-translate-y-1"
              style={{ backgroundColor: `${ACCENTS[i % ACCENTS.length]}55` }}
            >
              {b.title.trim().charAt(0).toUpperCase() || "?"}
            </Link>
          ))}
          <button
            onClick={createBoard}
            disabled={creating}
            title="New board"
            className="pill flex h-14 w-14 shrink-0 items-center justify-center bg-ink font-display text-2xl font-bold text-cream transition-transform hover:-translate-y-1"
          >
            +
          </button>
        </div>

        {/* board grid */}
        {boards.length === 0 ? (
          <div className="frame mx-auto max-w-md rotate-[-1deg] p-10 text-center">
            <div className="text-4xl">🖼️</div>
            <h2 className="mt-2 font-display text-2xl font-bold">
              No boards yet!
            </h2>
            <p className="mt-1 mb-5 text-sm text-ink/70">
              Make your first board and start tacking things up.
            </p>
            <button
              onClick={createBoard}
              disabled={creating}
              className="btn-pill bg-coral px-6 py-3 text-white"
            >
              {creating ? "Creating…" : "+ New board"}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {boards.map((b, i) => (
              <Link
                key={b.id}
                href={`/b/${b.id}`}
                className="frame group block overflow-hidden transition-transform hover:-translate-y-1"
                style={{ rotate: `${((i % 3) - 1) * 1.2}deg` }}
              >
                {/* thumbnail */}
                <div
                  className="flex h-40 items-center justify-center border-b-[3px] border-ink bg-cover bg-center"
                  style={
                    b.thumbnailUrl
                      ? { backgroundImage: `url(${b.thumbnailUrl})` }
                      : { backgroundColor: `${ACCENTS[i % ACCENTS.length]}40` }
                  }
                >
                  {!b.thumbnailUrl && <span className="text-4xl">🎨</span>}
                </div>

                <div className="p-4">
                  <h3 className="truncate font-display text-xl font-bold">
                    {b.title}
                  </h3>
                  <div className="mt-3 flex items-center justify-between">
                    {/* avatar stack */}
                    <div className="flex -space-x-2">
                      {b.members.slice(0, 4).map((m) => (
                        <Avatar key={m.id} name={m.display_name} color={m.color} />
                      ))}
                      {b.members.length > 4 && (
                        <div className="pill flex h-8 w-8 items-center justify-center bg-card text-xs font-bold">
                          +{b.members.length - 4}
                        </div>
                      )}
                    </div>
                    {/* stat pills */}
                    <span className="stat-pill pill bg-ink px-2.5 py-1 text-cream">
                      {b.pinCount} PIN{b.pinCount === 1 ? "" : "S"}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
