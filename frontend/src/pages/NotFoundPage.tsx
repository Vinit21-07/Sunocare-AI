import { Link } from "react-router-dom";
import { FileQuestion } from "lucide-react";
import { PageContainer } from "../components/layout";
import { Button, EmptyState } from "../components/ui";

export function NotFoundPage() {
  return (
    <PageContainer maxWidth="md" className="py-16">
      <EmptyState
        icon={<FileQuestion className="h-6 w-6" aria-hidden="true" />}
        title="Page not found"
        description="The page you requested does not exist or has been moved."
        action={
          <Link to="/">
            <Button variant="primary">Back to System Status</Button>
          </Link>
        }
      />
    </PageContainer>
  );
}
