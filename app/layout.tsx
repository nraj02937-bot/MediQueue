import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata={title:"MediQueue | Clinic management",description:"Online tokens, real-time clinic queue and digital prescriptions for a student project."};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
