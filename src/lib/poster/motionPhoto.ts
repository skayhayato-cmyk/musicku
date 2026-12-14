/**
 * Android Motion Photo: one JPEG that carries a short MP4 after the picture, described by XMP.
 * Format: https://developer.android.com/media/platform/motion-photo-format
 * The older MicroVideo tags are written too, because some phone brands still look for them.
 */
function xmpPacket(videoBytes: number) {
  return `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about=""
 xmlns:GCamera="http://ns.google.com/photos/1.0/camera/"
 xmlns:Container="http://ns.google.com/photos/1.0/container/"
 xmlns:Item="http://ns.google.com/photos/1.0/container/item/"
 GCamera:MotionPhoto="1"
 GCamera:MotionPhotoVersion="1"
 GCamera:MotionPhotoPresentationTimestampUs="0"
 GCamera:MicroVideo="1"
 GCamera:MicroVideoVersion="1"
 GCamera:MicroVideoOffset="${videoBytes}"
 GCamera:MicroVideoPresentationTimestampUs="0">
<Container:Directory>
<rdf:Seq>
<rdf:li rdf:parseType="Resource">
<Container:Item Item:Mime="image/jpeg" Item:Semantic="Primary" Item:Length="0" Item:Padding="0"/>
</rdf:li>
<rdf:li rdf:parseType="Resource">
<Container:Item Item:Mime="video/mp4" Item:Semantic="MotionPhoto" Item:Length="${videoBytes}" Item:Padding="0"/>
</rdf:li>
</rdf:Seq>
</Container:Directory>
</rdf:Description>
</rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
}

/** Galleries expect the name to end in MP.jpg; some brands also look for the MVIMG_ start */
function fileName(date: Date) {
  const two = (n: number) => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}${two(date.getMonth() + 1)}${two(date.getDate())}`;
  const time = `${two(date.getHours())}${two(date.getMinutes())}${two(date.getSeconds())}`;
  return `MVIMG_${day}_${time}_MP.jpg`;
}

export async function buildMotionPhoto(still: Blob, video: Blob): Promise<File> {
  const jpeg = new Uint8Array(await still.arrayBuffer());
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error('The still is not a JPEG');

  // XMP goes after the start marker and any JFIF or EXIF header
  let at = 2;
  while (jpeg[at] === 0xff && (jpeg[at + 1] === 0xe0 || jpeg[at + 1] === 0xe1)) {
    at += 2 + ((jpeg[at + 2] << 8) | jpeg[at + 3]);
  }

  const text = new TextEncoder().encode(`http://ns.adobe.com/xap/1.0/\0${xmpPacket(video.size)}`);
  const length = text.length + 2;
  const marker = new Uint8Array([0xff, 0xe1, length >> 8, length & 0xff]);

  return new File([jpeg.subarray(0, at), marker, text, jpeg.subarray(at), video], fileName(new Date()), {
    type: 'image/jpeg',
  });
}
