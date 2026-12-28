"use client";

import { useEffect, useState } from "react";
import { Search, UserPlus, Users, X } from "lucide-react";
import { maxCohosts, type Cohost } from "@oasis/shared";

async function lookup(fields: Record<string, string>, signal?: AbortSignal) {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  const response = await fetch("/api/cohosts", {
    method: "POST", headers: { "x-request-id": crypto.randomUUID() }, body, signal,
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || "Couldn’t look up co-hosts.");
  return result as { members: Cohost[]; hostId: string };
}

function Identity({ person }: { person: Cohost }) {
  return <span className="cohost-name">{person.name}
    <small>{person.username && "@" + person.username + " · "}{person.id}</small>
  </span>;
}

export function CohostPicker({ initial, busy, onSelection }: {
  initial?: { id: number; updatedAt: string }; busy: boolean; onSelection?: (names: string[]) => void;
}) {
  const [people, setPeople] = useState<Cohost[] | null>(initial ? null : []);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Cohost[]>([]);
  const [hostId, setHostId] = useState("");
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [changed, setChanged] = useState(false);

  function select(next: Cohost[]) {
    setPeople(next);
    setChanged(true);
    onSelection?.(next.map(person => person.name));
  }

  useEffect(() => {
    if (!initial) return;
    const controller = new AbortController();
    setError("");
    lookup({ eventId: String(initial.id), version: initial.updatedAt }, controller.signal)
      .then(data => { if (!controller.signal.aborted) setPeople(data.members); })
      .catch(err => { if (!controller.signal.aborted) setError(err.message || "Couldn’t load co-hosts."); });
    return () => controller.abort();
  }, [initial, retry]);

  async function search() {
    if (searching || busy || !query.trim()) return;
    setSearching(true);
    setError("");
    setResults([]);
    try {
      const data = await lookup({ query: query.trim() });
      setResults(data.members);
      setHostId(data.hostId);
      if (!data.members.length) setError("No matches. Try a Discord username or user ID.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t search Discord.");
    } finally { setSearching(false); }
  }

  return <fieldset disabled={busy}>
    <legend><Users size={19}/> Co-hosts <small>Optional</small></legend>
    {!people && !error && <p role="status">Loading co-hosts…</p>}
    {!people && error && <button type="button" className="button button-ghost" onClick={() => setRetry(retry + 1)}>Retry loading co-hosts</button>}
    {people && <>
      {changed && <input type="hidden" name="cohosts" value={JSON.stringify(people.map(person => person.id))}/>}
      {people.length > 0 && <ul className="cohost-list">{people.map(person =>
        <li key={person.id}><Identity person={person}/>
          <button type="button" className="button button-ghost" aria-label={"Remove " + person.name} onClick={() => {
            select(people.filter(other => other.id !== person.id));
          }}><X size={15}/> Remove</button>
        </li>)}</ul>}
      {people.length < maxCohosts && <>
        <div className="cohost-search">
          <label>Find a co-host
            <input type="search" autoComplete="off" maxLength={100} value={query} disabled={searching}
              placeholder="Discord name, nickname or user ID"
              onChange={e => { setQuery(e.target.value); setResults([]); setError(""); }}
              onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void search(); } }}/>
          </label>
          <button type="button" className="button button-ghost" disabled={searching || !query.trim()} onClick={search}>
            <Search size={16}/>{searching ? "Searching…" : "Search"}
          </button>
        </div>
        {results.length > 0 && <ul className="cohost-list" aria-label="Discord matches">{results.map(person => {
          const reason = person.id === hostId ? "Host" : people.some(p => p.id === person.id) ? "Already added" : "";
          return <li key={person.id}><Identity person={person}/>
            {reason ? <small>{reason}</small> : <button type="button" className="button button-ghost" onClick={() => {
              select([...people, person]); setResults([]); setQuery("");
            }}><UserPlus size={16}/> Add</button>}
          </li>;
        })}</ul>}
      </>}
      {changed && <small className="cohost-help" role="status">Save the event to apply your co-host changes.</small>}
    </>}
    {error && <p className="data-error" role="alert">{error}</p>}
  </fieldset>;
}
