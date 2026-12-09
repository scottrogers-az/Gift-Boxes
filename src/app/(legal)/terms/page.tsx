import { permanentRedirect } from "next/navigation";

export default function TermsRedirect() {
  permanentRedirect("/policies/terms-of-service");
}
