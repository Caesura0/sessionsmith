import { useEffect, useRef } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { CopyPlus, Settings, Home as HomeIcon, LayoutTemplate, LogOut, Palette } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "../../utils/cn";
import { useAuth } from "../../context/AuthContext";

import { useAppStore } from "../../store/store";

export function Layout() {
    const location = useLocation();
    const { logout, isGuest } = useAuth();
    const mainRef = useRef<HTMLElement>(null);
    const isFirstRender = useRef(true);
    const hasHydrated = useAppStore(state => state._hasHydrated);

    const primaryLinks = [
        { name: "Home", href: "/", icon: HomeIcon },
        { name: "Session Notes", href: "/editor", icon: CopyPlus },
    ];

    const configLinks = [
        { name: "Prompt Setup", href: "/prompt-setup", icon: LayoutTemplate },
        { name: "Visual Themes", href: "/visual-themes", icon: Palette },
        { name: "Import/Export Data", href: "/settings", icon: Settings },
    ];

    // Single-page navigation doesn't reload, so tell assistive tech the page changed:
    // update the document title and move focus to the main region.
    useEffect(() => {
        const current = [...primaryLinks, ...configLinks].find(
            (l) => l.href === "/" ? location.pathname === "/" : location.pathname.startsWith(l.href)
        );
        document.title = current ? `${current.name} · SessionSmith` : "SessionSmith";
        if (isFirstRender.current) {
            isFirstRender.current = false;
            return;
        }
        mainRef.current?.focus({ preventScroll: true });
        // primaryLinks/configLinks are static; only the path matters.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [location.pathname]);

    function NavLink({ link }: { link: { name: string; href: string; icon: LucideIcon } }) {
        const isActive = location.pathname.startsWith(link.href) && (link.href !== '/' || location.pathname === '/');
        return (
            <Link
                key={link.name}
                to={link.href}
                title={link.name}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                    "flex items-center justify-center sm:justify-start px-3 py-3 rounded-xl transition-all duration-200 group cursor-pointer",
                    isActive
                        ? "bg-accent-blue/10 text-accent-blue font-medium shadow-sm border border-accent-blue/20"
                        : "text-light-4 hover:bg-dark-3 hover:text-light-1 border border-transparent"
                )}
            >
                <link.icon aria-hidden="true" className={cn("w-5 h-5 transition-transform duration-200", isActive ? "scale-110" : "group-hover:scale-110")} />
                <span className="sr-only sm:not-sr-only sm:ml-3 whitespace-nowrap">{link.name}</span>
            </Link>
        );
    }

    if (!hasHydrated) {
        return (
            <div className="flex h-screen w-full items-center justify-center bg-dark-1 text-light-2 theme-transition">
                <div role="status" aria-live="polite" className="flex flex-col items-center gap-4">
                    <div aria-hidden="true" className="h-8 w-8 animate-spin rounded-full border-4 border-accent-blue border-t-transparent"></div>
                    <p className="text-sm font-medium text-light-4 motion-safe:animate-pulse">Loading workspace...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="flex h-screen w-full text-light-2 overflow-hidden theme-transition">
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-xl focus:bg-accent-solid focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
            >
                Skip to main content
            </a>
            {/* Sidebar */}
            <aside className="w-[4.5rem] sm:w-64 border-r border-dark-3 bg-dark-2 flex flex-col shrink-0 transition-all duration-300">
                <div className="h-16 flex items-center justify-center sm:justify-start sm:px-6 border-b border-dark-3 text-light-1">
                    <CopyPlus aria-hidden="true" className="w-6 h-6 text-accent-blue" />
                    <span className="ml-3 font-semibold text-lg hidden sm:block tracking-wide">SessionSmith</span>
                </div>

                <nav aria-label="Main" className="flex-1 flex flex-col gap-6 p-3 overflow-y-auto mt-2">
                    <div className="flex flex-col gap-2">
                        <div className="hidden sm:block text-xs font-semibold text-light-4 uppercase tracking-wider px-3 mb-1">Menu</div>
                        {primaryLinks.map((link) => <NavLink key={link.href} link={link} />)}
                    </div>
                </nav>

                <nav aria-label="Configuration" className="p-3 border-t border-dark-3 w-full flex flex-col gap-2">
                    <div aria-hidden="true" className="hidden sm:block text-xs font-semibold text-light-4 uppercase tracking-wider px-3 mb-1">Configuration</div>
                    {configLinks.map((link) => <NavLink key={link.href} link={link} />)}
                </nav>

                <div className="p-3 border-t border-dark-3 w-full mt-auto">
                    <button
                        onClick={logout}
                        title={isGuest ? "Leave Guest Mode" : "Sign Out"}
                        className="w-full flex items-center justify-center sm:justify-start px-3 py-3 rounded-xl transition-all duration-200 group cursor-pointer text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/20"
                    >
                        <LogOut aria-hidden="true" className="w-5 h-5 transition-transform duration-200 group-hover:scale-110" />
                        <span className="sr-only sm:not-sr-only sm:ml-3 whitespace-nowrap font-medium">{isGuest ? "Leave Guest Mode" : "Sign Out"}</span>
                    </button>
                </div>
            </aside>

            {/* Main Content Area */}
            <main id="main-content" ref={mainRef} tabIndex={-1} className="flex-1 h-full overflow-y-auto relative focus:outline-none">
                <div className="mx-auto max-w-5xl p-4 sm:p-6 lg:p-10 w-full animate-in fade-in duration-500 fill-mode-both h-full">
                    <Outlet />
                </div>
            </main>
        </div>
    );
}
