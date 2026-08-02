import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDUcr7o-M_4kTyO_wurwzSvASFHvoC-Kc8",
  authDomain: "encompax-prod.firebaseapp.com",
  projectId: "encompax-prod",
  storageBucket: "encompax-prod.firebasestorage.app",
  messagingSenderId: "111381214769",
  appId: "1:111381214769:web:9a4ff0102d924c3c77c710",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const launchCode = new URLSearchParams(window.location.search).get('encompax_launch');
if (launchCode) {
  window.location.replace(`/workflow.html${window.location.search}`);
}

const FALLBACK_SITE = { contactEmail: "support@encompax.com" };

const FALLBACK_CATALOG = {
  support: {
    defaultEmail: "support@encompax.com",
    helpHref: "https://www.encompax.com/help.html",
    faqHref: "https://www.encompax.com/faq.html",
    termsHref: "https://www.encompax.com/terms.html",
    privacyHref: "https://www.encompax.com/privacy.html",
    rolloutDeskLabel: "Encompax rollout and workspace desk",
    businessContacts: {
      supportEmail: "support@encompax.com",
      billingEmail: "billing@encompax.com",
      securityEmail: "security@encompax.com",
    },
  },
  modules: {
    fusion: {
      key: "fusion",
      label: "Fusion Production Resource Planning",
      statusLabel: "Staging prep",
      launchMode: "workspace",
      packageKeys: ["team", "enterprise"],
      liveUrl: "https://fusion.encompax.io/",
    },
  },
  packages: [
    {
      key: "team",
      label: "Team planning rollout",
      title: "Team planning rollout",
      description:
        "Governed production planning workspace for inventory intake, reservations, BOM visibility, and scheduling review under the shared Encompax identity model.",
    },
    {
      key: "enterprise",
      label: "Enterprise planning network",
      title: "Enterprise planning network",
      description:
        "Multi-site planning posture staged for broader execution coordination, cross-module reporting, and future reviewed agent lanes after the first workflow model is proven.",
    },
  ],
};

const state = { siteConfig: FALLBACK_SITE, catalog: FALLBACK_CATALOG, profile: null, user: null };

const elements = {
  search: document.getElementById("shellSearch"),
  searchableCards: Array.from(document.querySelectorAll(".searchable-card")),
  userGreeting: document.getElementById("userGreeting"),
  moduleStatusLabel: document.getElementById("moduleStatusLabel"),
  launchModeLabel: document.getElementById("launchModeLabel"),
  supportDeskLabel: document.getElementById("supportDeskLabel"),
  signedInPostureLabel: document.getElementById("signedInPostureLabel"),
  primaryLaunchLink: document.getElementById("primaryLaunchLink"),
  accessHeading: document.getElementById("accessHeading"),
  accessBody: document.getElementById("accessBody"),
  accessPill: document.getElementById("accessPill"),
  accessActions: document.getElementById("accessActions"),
  profilePanel: document.getElementById("profilePanel"),
  profileName: document.getElementById("profileName"),
  profileEmail: document.getElementById("profileEmail"),
  profileOrganization: document.getElementById("profileOrganization"),
  profileModuleAccess: document.getElementById("profileModuleAccess"),
  profilePreferredModule: document.getElementById("profilePreferredModule"),
  orgStatusPill: document.getElementById("orgStatusPill"),
  nextStepList: document.getElementById("nextStepList"),
  supportEmailValue: document.getElementById("supportEmailValue"),
  billingEmailValue: document.getElementById("billingEmailValue"),
  securityEmailValue: document.getElementById("securityEmailValue"),
  rolloutDeskValue: document.getElementById("rolloutDeskValue"),
  helpLink: document.getElementById("helpLink"),
  faqLink: document.getElementById("faqLink"),
  privacyLink: document.getElementById("privacyLink"),
  termsLink: document.getElementById("termsLink"),
  footerSupportLink: document.getElementById("footerSupportLink"),
  footerBillingLink: document.getElementById("footerBillingLink"),
  footerSecurityLink: document.getElementById("footerSecurityLink"),
  packageGrid: document.getElementById("packageGrid"),
};

init().catch((error) => console.error("Fusion launch shell failed to initialize", error));

async function init() {
  bindSearch();
  const [siteConfig, catalog] = await Promise.all([loadSiteConfig(), loadCatalog()]);
  state.siteConfig = siteConfig;
  state.catalog = catalog;
  applyCatalogCopy();

  onAuthStateChanged(auth, async (user) => {
    state.user = user || null;
    if (!user) {
      renderSignedOutState();
      return;
    }
    try {
      const profile = await loadUserProfile(user.uid);
      state.profile = profile;
      renderSignedInState(user, profile);
    } catch (error) {
      console.error("Failed to load Fusion workspace profile", error);
      renderSignedInFallback(user);
    }
  });
}

async function loadSiteConfig() {
  try {
    const snap = await getDoc(doc(db, "site_config", "global"));
    return snap.exists() ? { ...FALLBACK_SITE, ...snap.data() } : FALLBACK_SITE;
  } catch {
    return FALLBACK_SITE;
  }
}

async function loadCatalog() {
  try {
    const snap = await getDoc(doc(db, "workspace_catalog", "global"));
    if (!snap.exists()) return FALLBACK_CATALOG;
    const raw = snap.data();
    return {
      ...FALLBACK_CATALOG,
      ...raw,
      support: {
        ...FALLBACK_CATALOG.support,
        ...(raw.support || {}),
        businessContacts: {
          ...FALLBACK_CATALOG.support.businessContacts,
          ...(raw.support?.businessContacts || {}),
        },
      },
      modules: {
        ...(raw.modules || {}),
        fusion: raw.modules?.fusion || FALLBACK_CATALOG.modules.fusion,
      },
    };
  } catch {
    return FALLBACK_CATALOG;
  }
}

async function loadUserProfile(uid) {
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? snap.data() : null;
}

function bindSearch() {
  elements.search?.addEventListener("input", () => {
    const query = String(elements.search.value || "").trim().toLowerCase();
    elements.searchableCards.forEach((card) => {
      const haystack = `${card.dataset.search || ""} ${card.textContent || ""}`.toLowerCase();
      card.classList.toggle("search-hidden", !!query && !haystack.includes(query));
    });
  });
}

function applyCatalogCopy() {
  const moduleConfig = state.catalog.modules.fusion || FALLBACK_CATALOG.modules.fusion;
  const support = state.catalog.support || FALLBACK_CATALOG.support;
  const contacts = support.businessContacts || FALLBACK_CATALOG.support.businessContacts;
  document.title = `Fusion | ${moduleConfig.label || "Encompax Production Resource Planning"}`;
  elements.moduleStatusLabel.textContent = moduleConfig.statusLabel || "Staging prep";
  elements.launchModeLabel.textContent = describeLaunchMode(moduleConfig.launchMode);
  elements.supportDeskLabel.textContent = support.rolloutDeskLabel || FALLBACK_CATALOG.support.rolloutDeskLabel;
  elements.rolloutDeskValue.textContent = support.rolloutDeskLabel || FALLBACK_CATALOG.support.rolloutDeskLabel;
  elements.supportEmailValue.textContent = contacts.supportEmail || support.defaultEmail;
  elements.billingEmailValue.textContent = contacts.billingEmail || "billing@encompax.com";
  elements.securityEmailValue.textContent = contacts.securityEmail || "security@encompax.com";
  elements.helpLink.href = support.helpHref || FALLBACK_CATALOG.support.helpHref;
  elements.faqLink.href = support.faqHref || FALLBACK_CATALOG.support.faqHref;
  elements.privacyLink.href = support.privacyHref || FALLBACK_CATALOG.support.privacyHref;
  elements.termsLink.href = support.termsHref || FALLBACK_CATALOG.support.termsHref;
  setMailLink(elements.footerSupportLink, contacts.supportEmail || support.defaultEmail || state.siteConfig.contactEmail);
  setMailLink(elements.footerBillingLink, contacts.billingEmail || "billing@encompax.com");
  setMailLink(elements.footerSecurityLink, contacts.securityEmail || "security@encompax.com");
  renderPackageCopy(moduleConfig);
}

function renderPackageCopy(moduleConfig) {
  const packageMap = new Map((state.catalog.packages || []).map((item) => [item.key, item]));
  const packageKeys = Array.isArray(moduleConfig.packageKeys) && moduleConfig.packageKeys.length ? moduleConfig.packageKeys : ["team", "enterprise"];
  const cards = packageKeys.map((key) => packageMap.get(key)).filter(Boolean).map((item) => `
    <div class="package-card">
      <span class="package-label">${escapeHtml(item.label || item.key)}</span>
      <strong>${escapeHtml(item.title || item.label || "Governed package")}</strong>
      <p>${escapeHtml(item.description || "")}</p>
    </div>
  `);
  if (cards.length) elements.packageGrid.innerHTML = cards.join("");
}

function renderSignedOutState() {
  elements.userGreeting.textContent = "Hello, operator";
  elements.signedInPostureLabel.textContent = "Profile required";
  elements.accessHeading.textContent = "Sign in through Encompax before entering Fusion";
  elements.accessBody.textContent = "Fusion uses the shared Encompax identity layer so planning access, support routing, rollout posture, and future cross-module upgrades stay attached to one governed account.";
  elements.accessPill.textContent = "Auth required";
  elements.accessPill.className = "pill";
  elements.profilePanel.classList.add("hidden");
}

function renderSignedInState(user, profile) {
  const firstName = getFirstName(user.displayName || profile?.displayName || user.email || "Operator");
  const moduleAccess = String(profile?.moduleAccess?.fusion || "pending").toLowerCase();
  const orgName = profile?.organization || "Pending organization";
  const active = moduleAccess === "active";
  elements.userGreeting.textContent = `Hello, ${firstName}`;
  elements.signedInPostureLabel.textContent = active ? "Workspace connected" : "Workspace review pending";
  elements.profilePanel.classList.remove("hidden");
  elements.profileName.textContent = user.displayName || profile?.displayName || "Encompax operator";
  elements.profileEmail.textContent = user.email || profile?.email || "No email available";
  elements.profileOrganization.textContent = orgName;
  elements.profileModuleAccess.textContent = active ? "Active workspace access" : "Pending rollout review";
  elements.profilePreferredModule.textContent = profile?.preferredModule || "fusion";
  elements.orgStatusPill.textContent = active ? "Module active" : "Module pending";
  elements.orgStatusPill.className = active ? "pill success" : "pill warning";
  elements.accessHeading.textContent = active ? "Your Fusion workspace is connected" : "Your Encompax account is active and Fusion is still in rollout review";
  elements.accessBody.textContent = active
    ? "Use the shared Encompax workspace to keep planning posture, support routing, and future cross-module expansion tied to one account layer."
    : "Fusion is attached to your Encompax profile, but rollout posture still needs to mature before full production planning access should open broadly.";
  elements.accessPill.textContent = active ? "Workspace ready" : "Staging prep";
  elements.accessPill.className = active ? "pill success" : "pill warning";
  elements.primaryLaunchLink.textContent = active ? "Open Encompax workspace" : "Review workspace posture";
  elements.nextStepList.innerHTML = active ? `
    <div class="step-card">
      <strong>Confirm your first production lane</strong>
      <p>Start with inventory intake and reservations before widening into broader execution coordination.</p>
    </div>
    <div class="step-card">
      <strong>Use saved data posture to improve planning quality</strong>
      <p>As source connectivity matures, Fusion can support stronger readiness and cross-module recommendations in the main Encompax workspace.</p>
    </div>
    <div class="step-card">
      <strong>Keep reviewed agent support visible</strong>
      <p>Use governed summaries and planning guidance first before any autonomous scheduling behavior is considered.</p>
    </div>
  ` : `
    <div class="step-card">
      <strong>Finish rollout posture before broad access</strong>
      <p>Keep Fusion in controlled launch mode while workspace identity, support routing, and planning scope are still being finalized.</p>
    </div>
    <div class="step-card">
      <strong>Start with one dependable data path</strong>
      <p>Use a stable intake or source connection before adding wider execution expectations.</p>
    </div>
    <div class="step-card">
      <strong>Expand only after planning readiness is visible</strong>
      <p>Cross-module upgrades should follow trusted planning posture, not precede it.</p>
    </div>
  `;
}

function renderSignedInFallback(user) {
  elements.userGreeting.textContent = `Hello, ${getFirstName(user.displayName || user.email || "Operator")}`;
  elements.signedInPostureLabel.textContent = "Workspace connected";
  elements.accessHeading.textContent = "Your Encompax account is signed in";
  elements.accessBody.textContent = "We could not load the full workspace profile right now, but the Fusion launch path should still begin from the shared Encompax workspace where approvals and support routing live.";
  elements.accessPill.textContent = "Profile partial";
  elements.accessPill.className = "pill warning";
}

function describeLaunchMode(mode) {
  if (mode === "workspace") return "Workspace-routed release";
  if (mode === "roadmap") return "Roadmap and rollout preparation";
  return "Governed release path";
}

function setMailLink(element, value) {
  if (!element || !value) return;
  element.href = `mailto:${value}`;
  element.textContent = value;
}

function getFirstName(value) {
  return String(value || "Operator").trim().split(/\s+/)[0];
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;")
    .replaceAll("'", "&#39;");
}
