"use client";

import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { XIcon } from "lucide-react";
import { searchDirectorSuggestions } from "@/lib/actions/lists";

type DirectorSearchProps = {
  directors: string[];
  onDirectorsChange: (directors: string[]) => void;
  disabled?: boolean;
};

export function DirectorSearch({
  directors,
  onDirectorsChange,
  disabled,
}: DirectorSearchProps) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const normalizedQuery = query.trim();

    abortRef.current?.abort();

    if (normalizedQuery.length < 2) {
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    const requestId = ++requestIdRef.current;

    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          controller.signal.throwIfAborted();
          const data = await searchDirectorSuggestions(normalizedQuery);
          controller.signal.throwIfAborted();

          if (requestId !== requestIdRef.current) {
            return;
          }

          setSuggestions(data);
          setHighlightIndex(-1);
        } catch (error) {
          if (
            error instanceof DOMException &&
            error.name === "AbortError"
          ) {
            return;
          }

          if (requestId === requestIdRef.current) {
            setSuggestions([]);
            setHighlightIndex(-1);
          }
        }
      })();
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function addDirector(name: string) {
    if (!directors.includes(name)) {
      onDirectorsChange([...directors, name]);
    }
    setQuery("");
    setSuggestions([]);
    setShowSuggestions(false);
    inputRef.current?.focus();
  }

  function removeDirector(name: string) {
    onDirectorsChange(directors.filter((d) => d !== name));
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIndex((i) => Math.min(i + 1, filteredSuggestions.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (highlightIndex >= 0 && filteredSuggestions[highlightIndex]) {
        addDirector(filteredSuggestions[highlightIndex]);
      }
    } else if (e.key === "Backspace" && query === "" && directors.length > 0) {
      removeDirector(directors[directors.length - 1]);
    }
  }

  const filteredSuggestions = suggestions.filter(
    (s) => !directors.includes(s)
  );

  return (
    <div ref={containerRef} className="relative">
      <div className="flex flex-wrap gap-2 mb-3">
        {directors.map((name) => (
          <Badge
            key={name}
            variant="secondary"
            className="gap-1.5 text-sm px-3 py-1.5"
          >
            {name}
            {!disabled && (
              <button
                type="button"
                onClick={() => removeDirector(name)}
                className="ml-0.5 hover:text-destructive transition-colors"
              >
                <XIcon className="size-3.5" />
              </button>
            )}
          </Badge>
        ))}
      </div>
      {!disabled && (
        <>
          <Input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              const nextQuery = e.target.value;
              setQuery(nextQuery);
              setShowSuggestions(true);
              setHighlightIndex(-1);
              if (nextQuery.trim().length < 2) {
                setSuggestions([]);
              }
            }}
            onFocus={() => setShowSuggestions(true)}
            onKeyDown={handleKeyDown}
            placeholder="Search directors..."
            className="h-12 text-base px-4"
          />
          {showSuggestions && filteredSuggestions.length > 0 && (
            <div className="absolute z-50 mt-2 w-full rounded-lg border bg-popover shadow-xl">
              {filteredSuggestions.map((name, index) => (
                <button
                  key={name}
                  type="button"
                  className={`w-full px-4 py-3 text-left text-base hover:bg-accent transition-colors first:rounded-t-lg last:rounded-b-lg ${
                    index === highlightIndex ? "bg-accent" : ""
                  }`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    addDirector(name);
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
