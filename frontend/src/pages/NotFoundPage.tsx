import { Link } from "react-router-dom";
import { FileQuestion } from "lucide-react";
import { PageContainer, PublicLayout } from "../components/layout";
import { Button, EmptyState } from "../components/ui";
import { useDocumentMeta } from "../hooks/useDocumentMeta";

export function NotFoundPage() {
  useDocumentMeta({
    title: "Page Not Found — SunoCare AI",
    description: "The requested page could not be found.",
  });

  return (
    <PublicLayout breadcrumbLabel="Not found">
      <PageContainer maxWidth="md" className="py-16">
        <EmptyState
          icon={<FileQuestion className="h-6 w-6" aria-hidden="true" />}
          title="Page not found"
          description="The page you requested does not exist or has been moved."
          action={
            <Link to="/">
              <Button variant="primary">Back to home</Button>
            </Link>
          }
        />
      </PageContainer>
    </PublicLayout>
  );
}
