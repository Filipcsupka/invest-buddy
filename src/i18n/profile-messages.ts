export const profileCopy = {
  en: {
    title: "Company profile", notComputed: "Profiles not computed yet", noData: "No data",
    names: { sustained: "Sustained growth", event_driven: "Higher volatility, event-driven", mixed: "Mixed profile", no_data: "No data" },
    tags: { event_driven: "Short-term profile", mixed: "Mixed profile", note: "Event-driven profile: bigger price swings tied to company news. A positive rule status here describes a shorter horizon, not a long-term hold. Informational only." },
    shortNote: "Event-driven profile: a positive rule status on this name describes a shorter horizon, not a long-term hold. Mixed profiles can show both. Informational only, not advice.",
    growers: "Sustained growers", events: "Higher volatility, event-driven",
    description: "The lists group companies by profile. Companies with the event-driven profile can have bigger price swings and results tied to company news. Status uses the same rules in both lists.",
    empty: "No names in this profile today.", ticker: "Company", status: "Status", profile: "Profile", risk: "Risk facts",
    revenue: "Revenue growth", cap: "Market cap", atr: "ATR", drawdown: "Drawdown", move: "5-day move", volume: "Volume ratio", billions: "bn USD",
    methodTitle: "Company profiles", methodBody: "Profiles describe stored revenue growth, size and price movement. Sustained growth requires four quarters of revenue growth, a large market cap, liquid trading and lower ATR. Higher volatility, event-driven covers smaller companies, larger swings or unusual recent movement. Mixed and No data appear when neither profile applies or inputs are missing. A profile does not change a ticker's status or score.",
  },
  sk: {
    title: "Profil firmy", notComputed: "Profily ešte nie sú vypočítané", noData: "Bez údajov",
    names: { sustained: "Stabilný rast", event_driven: "Vyššia volatilita a citlivosť na udalosti", mixed: "Zmiešaný profil", no_data: "Bez údajov" },
    tags: { event_driven: "Krátkodobý profil", mixed: "Zmiešaný profil", note: "Profil citlivý na udalosti: väčšie výkyvy ceny spojené so správami o firme. Priaznivé vyhodnotenie sa tu týka kratšieho horizontu, nie dlhodobého držania. Len na informáciu." },
    shortNote: "Profil citlivý na udalosti: priaznivé vyhodnotenie sa pri tejto firme týka kratšieho horizontu, nie dlhodobého držania. Zmiešaný profil môže mať znaky oboch. Len na informáciu, nie poradenstvo.",
    growers: "Stabilne rastúce firmy", events: "Vyššia volatilita a citlivosť na udalosti",
    description: "Zoznamy rozdeľujú firmy podľa profilu. Firmy s profilom citlivým na udalosti môžu mať väčšie výkyvy ceny a výsledky závislé od správ o firme. Stav sa v oboch zoznamoch určuje podľa rovnakých pravidiel.",
    empty: "Dnes nemá tento profil žiadna firma.", ticker: "Firma", status: "Stav", profile: "Profil", risk: "Údaje o riziku",
    revenue: "Rast tržieb", cap: "Trhová kapitalizácia", atr: "ATR", drawdown: "Pokles od maxima", move: "Zmena za 5 dní", volume: "Pomer objemu", billions: "mld. USD",
    methodTitle: "Profily firiem", methodBody: "Profil opisuje rast tržieb, veľkosť firmy a pohyb ceny. Stabilný rast vyžaduje štyri štvrťroky rastu tržieb, veľkú trhovú kapitalizáciu, likvidné obchodovanie a nižší ATR. Profil „Vyššia volatilita a citlivosť na udalosti“ zahŕňa menšie firmy, väčšie výkyvy alebo nezvyčajný nedávny pohyb ceny. „Zmiešaný profil“ a „Bez údajov“ sa zobrazia, keď nezodpovedá ani jeden profil alebo chýbajú vstupné údaje. Profil nemení stav ani skóre akcie.",
  },
} as const;
