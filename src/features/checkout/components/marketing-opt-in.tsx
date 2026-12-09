"use client";

import { createContext, useContext, useId, useState } from "react";

interface OptInState {
  accepted: boolean;
  setAccepted: (value: boolean) => void;
}

const OptInContext = createContext<OptInState>({ accepted: false, setAccepted: () => {} });

/** Shared by the cart drawer and the cart page, so the choice carries over between them. */
export function MarketingOptInProvider({ defaultChecked, children }: { defaultChecked: boolean; children: React.ReactNode }) {
  const [accepted, setAccepted] = useState(defaultChecked);
  return <OptInContext.Provider value={{ accepted, setAccepted }}>{children}</OptInContext.Provider>;
}

export function useMarketingOptIn(): OptInState {
  return useContext(OptInContext);
}

export function MarketingOptInCheckbox() {
  const id = useId();
  const { accepted, setAccepted } = useMarketingOptIn();
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
      <input
        id={id}
        type="checkbox"
        checked={accepted}
        onChange={(e) => setAccepted(e.target.checked)}
        className="size-4 accent-current"
      />
      Email me with news and offers
    </label>
  );
}
