import {
	Decoder,
	Demuxer,
	Encoder,
	FilterAPI,
	Muxer,
	pipeline,
} from "node-av/api";
import { FF_ENCODER_LIBVPX_VP9 } from "node-av/constants";

export interface PreviewOptions {
	partCount: number;
	partLengthInSeconds: number;
	size: number;
}

export async function buildPreview(
	inputFilePath: string,
	outputFilePath: string,
	options: Partial<PreviewOptions>,
): Promise<void> {
	const o = {
		partCount: 5,
		partLengthInSeconds: 2,
		size: 256,
		...options,
	};

	const opts = {
		...o,
		parts: o.partCount.toFixed(0),
		size: o.size.toFixed(0),
	};

	await using input = await Demuxer.open(inputFilePath);

	const videoStream = input.video();
	if (!videoStream) {
		throw new Error("Could not find a video stream.");
	}

	const durationSeconds = input.duration;
	if (!(durationSeconds > 0)) {
		throw new Error("Could not decode duration.");
	}

	let partSelectorFilters: string[] = [];

	// The preview video will be partLengthInSeconds * partCount long
	// In case the full video is shorter, we just re-encode the whole video (with the cropped size)
	if (durationSeconds >= o.partLengthInSeconds * o.partCount) {
		const partOffset = durationSeconds / o.partCount;

		// Take only some frames matching the patterns specified after "select=" (see https://superuser.com/a/1189546)
		partSelectorFilters = [
			`select='lt(mod(t,${partOffset}),${o.partLengthInSeconds})'`,
			"setpts=N/FRAME_RATE/TB",
		];
	}

	using decoder = await Decoder.create(videoStream);

	using filter = FilterAPI.create(
		[
			// "crop to fit" $opts.size (see this answer: https://superuser.com/a/1136305)
			`scale=w=${opts.size}:h=${opts.size}:force_original_aspect_ratio=increase`,
			`crop=${opts.size}:${opts.size}`,
			...partSelectorFilters,
			"format=yuv420p", // increase compat; see: https://trac.ffmpeg.org/wiki/Encode/VP9
		].join(","),
		// Required for FRAME_RATE in setpts to be defined
		{ framerate: videoStream.avgFrameRate },
	);

	using encoder = await Encoder.create(FF_ENCODER_LIBVPX_VP9, {
		decoder,
		filter,
		context: {
			bitRate: "2000k",
			rcMaxRate: "2500k",
			threadCount: 0,
		},
		options: {
			"row-mt": true,
			quality: "good",
			crf: 22,
		},
	});

	// Only the video stream is added, so the output has no audio
	await using output = await Muxer.open(outputFilePath, {
		format: "mp4",
		options: {
			movflags: "+faststart", // optimize video for streaming, especially important for thumbnails (if this applies to VP9)
		},
	});

	await pipeline(input, decoder, filter, encoder, output).completion;
}
