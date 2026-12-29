import { useEffect, useState } from "react";

export function usePremium(expires: number) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function check() {
      const remaining = expires - Date.now();
      setActive(remaining > 0);
      if (remaining > 0) timer = setTimeout(check, Math.min(remaining, 86400000));
    }
    check();
    return () => clearTimeout(timer);
  }, [expires]);
  return active;
}
