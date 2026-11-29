import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'

const console = 'https://console.cloud.google.com'
// Each step with the console page it happens on, so the owner never hunts through Google Cloud's menus.
const steps: { text: string; link?: { href: string; label: string } }[] = [
  { text: 'Create a project in Google Cloud.', link: { href: `${console}/projectcreate`, label: 'New project' } },
  { text: 'Enable the YouTube Data API v3 for it.', link: { href: `${console}/apis/library/youtube.googleapis.com`, label: 'YouTube Data API v3' } },
  { text: 'Set up the consent screen: app name ClipFarm, audience External, and your email as the contact.', link: { href: `${console}/auth/overview`, label: 'Google Auth Platform' } },
  { text: 'Under Data access, add the scopes youtube.upload and youtube.readonly.', link: { href: `${console}/auth/scopes`, label: 'Data access' } },
  { text: 'Under Audience, choose Publish app so it is In production. Your own use needs no verification, and sign-ins stop expiring every 7 days.', link: { href: `${console}/auth/audience`, label: 'Audience' } },
  { text: 'Create an OAuth client of type Desktop app, then copy its client ID and secret into the form below.', link: { href: `${console}/auth/clients/create`, label: 'Create client' } },
  { text: 'Connect your channel under YouTube channels and choose “Your Google project”. Click past Google’s “unverified app” warning: the app is yours.' },
]

// How to bring your own Google project, so your uploads use your own daily allowance.
export function OwnProjectGuide() {
  return <Collapsible className="px-5 py-3">
    <CollapsibleTrigger className="group inline-flex cursor-pointer items-center gap-1 text-sm font-medium">
      How to set up your own Google project
      <ChevronDown className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
    </CollapsibleTrigger>
    <CollapsibleContent>
      <ol className="mt-3 grid list-decimal gap-2 pl-5 text-sm">
        {steps.map((step) => <li key={step.text}>
          {step.text}
          {step.link && <> <a className="inline-flex items-center gap-0.5 text-primary hover:underline" href={step.link.href} target="_blank" rel="noreferrer">
            {step.link.label}<ArrowUpRight className="size-3.5" aria-hidden="true" /></a></>}
        </li>)}
      </ol>
      <p className="mt-3 text-sm text-muted-foreground">About ten minutes, and free. Your project gets its own 100 uploads a day. Until it passes YouTube’s audit, uploads arrive private and you make them public in YouTube Studio.</p>
    </CollapsibleContent>
  </Collapsible>
}
