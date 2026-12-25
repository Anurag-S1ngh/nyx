import type { Metadata } from "next";
import { Host_Grotesk, Inter } from "next/font/google";

import "../index.css";
import Footer from "@/components/footer";
import Header from "@/components/header";
import Providers from "@/components/providers";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

const display = Host_Grotesk({
	variable: "--font-display",
	subsets: ["latin"],
});

export const metadata: Metadata = {
	title: "Nyx: the fitting room you can hear",
	description:
		"Virtual try-on for blind and low-vision shoppers. Nyx tells you how a garment fits, and when not to trust the picture.",
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html
			lang="en"
			suppressHydrationWarning
			className={`${inter.variable} ${display.variable}`}
		>
			<body className="overflow-x-clip antialiased">
				<Providers>
					<a
						href="#main"
						className="focus:bg-background sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:p-3"
					>
						Skip to content
					</a>
					<div className="grid min-h-svh grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr_auto]">
						<Header />
						<main
							id="main"
							tabIndex={-1}
							className="mx-auto w-full max-w-[1072px] px-6 py-10 text-[17px] leading-[26px] outline-none"
						>
							{children}
						</main>
						<Footer />
					</div>
					{/* Spoken messages land here when "Nyx voice" is off. */}
					<div
						id="nyx-live"
						aria-live="polite"
						aria-atomic="true"
						className="sr-only"
					/>
				</Providers>
			</body>
		</html>
	);
}
