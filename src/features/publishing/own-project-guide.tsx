import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { callbackAddress, type SignInProvider } from './api'

type Step = { text: string; link?: { href: string; label: string } }
type Guide = { title: string; steps: (address: string) => Step[]; note: string }

const google = 'https://console.cloud.google.com'
const tiktok = 'https://developers.tiktok.com'
const meta = 'https://developers.facebook.com'

// Each step with the page it happens on, so the owner never hunts through a developer console's menus.
const guides: Record<SignInProvider, Guide> = {
  youtube: {
    title: 'How to set up your own Google project',
    steps: () => [
      { text: 'Create a project in Google Cloud.', link: { href: `${google}/projectcreate`, label: 'New project' } },
      { text: 'Enable the YouTube Data API v3 for it.', link: { href: `${google}/apis/library/youtube.googleapis.com`, label: 'YouTube Data API v3' } },
      { text: 'Set up the consent screen: app name ClipFarm, audience External, and your email as the contact.', link: { href: `${google}/auth/overview`, label: 'Google Auth Platform' } },
      { text: 'Under Data access, add the scopes youtube.upload and youtube.readonly.', link: { href: `${google}/auth/scopes`, label: 'Data access' } },
      { text: 'Under Audience, choose Publish app so it is In production. Your own use needs no verification, and sign-ins stop expiring every 7 days.', link: { href: `${google}/auth/audience`, label: 'Audience' } },
      { text: 'Create an OAuth client of type Desktop app, then copy its client ID and secret into the form below.', link: { href: `${google}/auth/clients/create`, label: 'Create client' } },
      { text: 'Connect your channel under YouTube channels and choose “Your Google project”. Click past Google’s “unverified app” warning: the app is yours.' },
    ],
    note: 'About ten minutes, and free. Your project gets its own 100 uploads a day. Until it passes YouTube’s audit, uploads arrive private and you make them public in YouTube Studio.',
  },
  tiktok: {
    title: 'How to set up your TikTok app',
    steps: (address) => [
      { text: 'Create an app in TikTok for Developers.', link: { href: `${tiktok}/apps`, label: 'Manage apps' } },
      { text: 'Add Login Kit with the platform Desktop, and the Content Posting API with Direct Post turned on.' },
      { text: 'Add the scopes user.info.basic, user.info.profile and video.publish.' },
      { text: `Under Login Kit, add this redirect URI exactly: ${address}` },
      { text: 'Copy the client key and client secret into the form below, then connect your account above.' },
    ],
    note: 'Until TikTok audits your app, it only takes posts set to Only me, while your TikTok account is private. Request the audit from the app’s Content Posting API page to post publicly.',
  },
  meta: {
    title: 'How to set up your Meta app',
    steps: (address) => [
      { text: 'Create an app of type Business in Meta for Developers, and add Facebook Login for Business.', link: { href: `${meta}/apps/creation/`, label: 'Create app' } },
      { text: `Under Facebook Login settings, add this to Valid OAuth Redirect URIs: ${address}. If Meta refuses an http address, turn off Enforce HTTPS while the app is in Development mode.` },
      { text: 'Leave the app in Development mode with yourself as an admin, so it can post without App Review.' },
      { text: 'Make your Instagram account a professional (creator or business) account and link it to a Facebook Page you manage.' },
      { text: 'Copy the app ID and app secret into the form below, then connect and choose the Pages to share.' },
    ],
    note: 'Facebook and Instagram Reels are always public. Meta allows 30 API posts a day per Page and 50 per Instagram account.',
  },
}

// How to bring your own app for a platform, so its posts use your own allowance.
export function SetupGuide({ provider }: { provider: SignInProvider }) {
  const guide = guides[provider]
  return <Collapsible className="px-5 py-3">
    <CollapsibleTrigger className="group inline-flex cursor-pointer items-center gap-1 text-sm font-medium">
      {guide.title}
      <ChevronDown className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
    </CollapsibleTrigger>
    <CollapsibleContent>
      <ol className="mt-3 grid list-decimal gap-2 pl-5 text-sm">
        {guide.steps(callbackAddress(provider)).map((step) => <li key={step.text} className="wrap-anywhere">
          {step.text}
          {step.link && <> <a className="inline-flex items-center gap-0.5 text-primary hover:underline" href={step.link.href} target="_blank" rel="noreferrer">
            {step.link.label}<ArrowUpRight className="size-3.5" aria-hidden="true" /></a></>}
        </li>)}
      </ol>
      <p className="mt-3 text-sm text-muted-foreground">{guide.note}</p>
    </CollapsibleContent>
  </Collapsible>
}

export function OwnProjectGuide() {
  return <SetupGuide provider="youtube" />
}
