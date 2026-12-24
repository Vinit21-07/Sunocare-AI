import { PageContainer, PublicLayout, Section } from "../components/layout";
import { Card, CardBody } from "../components/ui";
import { ResponsiveImageSlot } from "../components/ui/ResponsiveImageSlot";
import { imageSlots, siteConfig } from "../content/site";
import { useDocumentMeta } from "../hooks/useDocumentMeta";

export function AboutPage() {
  useDocumentMeta({
    title: "About — SunoCare AI",
    description:
      "Learn about the mission behind SunoCare AI and why multilingual clinical communication matters in India.",
  });

  return (
    <PublicLayout breadcrumbLabel="About">
      <PageContainer className="py-10 sm:py-14 space-y-12">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-4">
            <h1 className="font-display text-display font-extrabold tracking-tight text-ink-900">
              About SunoCare AI
            </h1>
            <p className="text-body text-ink-700">
              SunoCare AI is an inclusive multilingual healthcare communication and documentation
              assistant built for India. Our mission is to help patients express symptoms in their
              preferred language while giving doctors clear, verifiable summaries.
            </p>
          </div>
          <div className="lg:col-span-6">
            <ResponsiveImageSlot slot={imageSlots["clinic-reception-india"]} />
          </div>
        </div>

        {siteConfig.team.length > 0 && (
          <Section title="Team">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {siteConfig.team.map((member) => (
                <Card key={member.name}>
                  <CardBody className="space-y-1.5">
                    <h3 className="font-display text-h4 font-bold text-ink-900">{member.name}</h3>
                    <p className="text-small font-medium text-brand-700">{member.role}</p>
                    <p className="text-small text-ink-600">{member.bio}</p>
                  </CardBody>
                </Card>
              ))}
            </div>
          </Section>
        )}
      </PageContainer>
    </PublicLayout>
  );
}
