(() => { const g = localStorage.getItem("ground") || "auto"; document.documentElement.dataset.ground = g !== "auto" ? g : matchMedia("(prefers-color-scheme: dark)").matches ? "slate" : "paper"; })();
