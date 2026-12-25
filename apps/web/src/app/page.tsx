"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AskPanel } from "@/components/nyx/ask-panel";
import { CaptureStep } from "@/components/nyx/capture-step";
import { CatalogStep, type Garment } from "@/components/nyx/catalog-step";
import { ComparePanel, type Tried } from "@/components/nyx/compare-panel";
import { ConsentStep } from "@/components/nyx/consent-step";
import { FitReport } from "@/components/nyx/fit-report";
import { TryOnView } from "@/components/nyx/try-on-view";
import { Welcome } from "@/components/nyx/welcome";
import { errorInfo } from "@/lib/errors";
import { say } from "@/lib/speech";
import { client, orpc } from "@/utils/orpc";

type Step = "welcome" | "consent" | "photo" | "catalog" | "tryon";

/** Survives a reload within the tab; gone when the tab closes. */
const SESSION_KEY = "nyx-session";
type Session = { consentId?: string; personPhotoId?: string; sample?: boolean };

const readSession = (): Session => {
	try {
		return JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "{}");
	} catch {
		return {};
	}
};

export default function Home() {
	const [step, setStep] = useState<Step>("welcome");
	const [session, setSession] = useState<Session>({});
	const [garment, setGarment] = useState<Garment | null>(null);
	const [tried, setTried] = useState(new Map<string, Tried>());
	const [uploading, setUploading] = useState(false);
	const [photoError, setPhotoError] = useState<string | null>(null);
	const garments = useQuery(orpc.garments.queryOptions());
	const status = useQuery(orpc.clothsyStatus.queryOptions());

	useEffect(() => setSession(readSession()), []);

	// "How it works" lives on the welcome screen, so its link leads back there.
	useEffect(() => {
		const onHash = () => {
			if (window.location.hash !== "#how") return;
			setStep("welcome");
			setTimeout(() => document.getElementById("how")?.scrollIntoView());
		};
		window.addEventListener("hashchange", onHash);
		return () => window.removeEventListener("hashchange", onHash);
	}, []);

	// A new step starts at the top, not where the last one was scrolled to.
	useEffect(() => {
		if (step === "welcome") return;
		window.history.replaceState(null, "", window.location.pathname);
		window.scrollTo(0, 0);
	}, [step]);

	const save = (next: Session) => {
		setSession(next);
		sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
	};

	function begin() {
		if (session.personPhotoId) setStep("catalog");
		else if (session.consentId) setStep("photo");
		else setStep("consent");
	}

	async function trySample() {
		try {
			const { personPhotoId } = await client.sampleModel();
			save({ personPhotoId, sample: true });
			setStep("catalog");
		} catch (e) {
			say(errorInfo(e).message);
		}
	}

	async function uploadPhoto(photo: Blob) {
		if (!session.consentId) return setStep("consent");
		setUploading(true);
		setPhotoError(null);
		try {
			const { personPhotoId } = await client.uploadPhoto({
				consentId: session.consentId,
				photo: new File([photo], "photo.jpg", { type: "image/jpeg" }),
			});
			save({ ...session, personPhotoId, sample: false });
			setStep("catalog");
		} catch (e) {
			const { message } = errorInfo(e);
			setPhotoError(message);
			say(message);
		} finally {
			setUploading(false);
		}
	}

	const newPhoto = () => {
		save({ consentId: session.sample ? undefined : session.consentId });
		setTried(new Map());
		setStep(session.sample || !session.consentId ? "consent" : "photo");
	};

	if (step === "welcome") {
		return <Welcome onStart={begin} onSample={trySample} />;
	}

	if (step === "consent") {
		return (
			<ConsentStep
				onConsented={(consentId) => {
					save({ consentId });
					setStep("photo");
				}}
				onSample={trySample}
			/>
		);
	}

	if (step === "photo")
		return (
			<CaptureStep onPhoto={uploadPhoto} busy={uploading} error={photoError} />
		);

	if (step === "tryon" && garment && session.personPhotoId) {
		return (
			<TryOnView
				personPhotoId={session.personPhotoId}
				garment={garment}
				onBack={() => setStep("catalog")}
				onNewPhoto={newPhoto}
				onDone={(row) => {
					setTried((m) =>
						new Map(m).set(row.garmentId, { garment, tryOnId: row.id }),
					);
					say("Your try-on is ready. This is an AI-made preview.", {
						interrupt: false,
					});
				}}
			>
				{(row) => (
					<>
						<FitReport tryOnId={row.id} garment={garment} />
						<AskPanel tryOnId={row.id} />
						<ComparePanel
							current={{ garment, tryOnId: row.id }}
							others={[...tried.values()].filter(
								(t) => t.garment.id !== garment.id,
							)}
						/>
					</>
				)}
			</TryOnView>
		);
	}

	return (
		<CatalogStep
			garments={garments.data}
			loading={garments.isLoading}
			triedIds={new Set(tried.keys())}
			paused={status.data?.canStartTryOn === false}
			onNewPhoto={newPhoto}
			onTry={(g) => {
				setGarment(g);
				setStep("tryon");
			}}
		/>
	);
}
