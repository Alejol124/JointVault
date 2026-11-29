import { Link } from "react-router";
import { EmptyState, PageHeader } from "../components/ui";

export function NotFound() {
  return (
    <>
      <PageHeader kicker="迷子" title="Lost page" />
      <EmptyState face="?!">
        This page isn't in the vault. <Link to="/">Go back to the dashboard</Link>.
      </EmptyState>
    </>
  );
}
