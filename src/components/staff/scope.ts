import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { sessionHome, getSession } from "@/lib/api/client";
import { staffApi, useMe, type Branch } from "./api";

const BRANCH_KEY = "cafehub_staff_branch";

/** Staff workspace scope from the real session: /me + branches + café profile.
 *  Branch defaults to me.branchId, then the last picked branch, then the first. */
export function useStaffScope() {
  const meQ = useMe();
  const me = meQ.data;
  const branchesQ = useQuery({ queryKey: ["staff", "branches"], queryFn: staffApi.branches, staleTime: 60_000 });
  const cafeQ = useQuery({ queryKey: ["staff", "cafe-profile"], queryFn: staffApi.cafeProfile, staleTime: 60_000 });
  const branches: Branch[] = branchesQ.data?.items ?? [];
  const [picked, setPicked] = useState<string | null>(() => {
    try { return localStorage.getItem(BRANCH_KEY); } catch { return null; }
  });
  const branch =
    branches.find((b) => b.id === picked) ??
    branches.find((b) => b.id === me?.branchId) ??
    branches[0];
  useEffect(() => {
    if (branch && picked !== branch.id) setPicked(branch.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branch?.id]);
  // Each component calls this hook separately, so a branch pick in the layout
  // header must broadcast to the page-level hook instances or the page keeps
  // querying the previously picked branch.
  useEffect(() => {
    const onPick = (e: Event) => setPicked((e as CustomEvent<string>).detail);
    window.addEventListener("cafehub:staff-branch", onPick);
    return () => window.removeEventListener("cafehub:staff-branch", onPick);
  }, []);
  const setBranchId = (id: string) => {
    setPicked(id);
    try { localStorage.setItem(BRANCH_KEY, id); } catch { /* ignore */ }
    window.dispatchEvent(new CustomEvent("cafehub:staff-branch", { detail: id }));
  };
  // Station-only staff (kitchen/barista) get the tickets nav, mirroring sessionHome().
  const stationOnly = sessionHome(getSession()) === "/staff/kitchen";
  return {
    me, branches, branch, setBranchId, stationOnly,
    cafeName: cafeQ.data?.cafeName ?? me?.tenantSlug ?? "",
    loading: meQ.isLoading || branchesQ.isLoading,
    error: (meQ.error ?? branchesQ.error) as Error | null,
  };
}
