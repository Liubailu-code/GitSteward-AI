import { forwardRef, useSyncExternalStore } from "react";

// Keep all routes inside the same index.html, including under a subdirectory.
const localFile = location.protocol === "file:";
function address(href) {
  if (localFile) return "#" + href;
  const { pathname, searchParams } = new URL(href, "https://sandbox.invalid");
  if (pathname !== "/") searchParams.set("view", pathname);
  return location.pathname + (searchParams.size ? "?" + searchParams : "");
}

function push(href) {
  const url = address(href);
  if (localFile) location.hash = url;
  else {
    // Embedded navigation should not fill the parent site's back stack.
    if (window.parent !== window) history.replaceState(null, "", url);
    else history.pushState(null, "", url);
    window.dispatchEvent(new Event("popstate"));
  }
  window.scrollTo(0, 0);
}

function subscribe(notify) {
  const event = localFile ? "hashchange" : "popstate";
  window.addEventListener(event, notify);
  return () => window.removeEventListener(event, notify);
}

function useRoute() {
  const url = useSyncExternalStore(subscribe, () => location.href);
  return localFile ? new URL(location.hash.slice(1) || "/", "https://sandbox.invalid") : new URL(url);
}

export function usePathname() {
  const route = useRoute();
  return localFile ? route.pathname : route.searchParams.get("view") || "/";
}

export function useParams() {
  return { id: usePathname().split("/")[2] };
}

export function useSearchParams() { return useRoute().searchParams; }
export function useRouter() { return { push }; }

export default forwardRef(function Link({ href, onClick, ...props }, ref) {
  return <a {...props} ref={ref} href={address(href)} onClick={event => {
    onClick?.(event);
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    push(href);
  }} />;
});
