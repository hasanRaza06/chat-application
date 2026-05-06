import { useEffect, useRef, useState } from "react";

const rtcConfig = {
  iceServers: [
    {
      urls: ["stun:stun.l.google.com:19302"]
    }
  ]
};

export function useCallEngine(socket, currentUser) {
  const peerConnections = useRef(new Map());
  const localStreamRef = useRef(null);
  const [activeCall, setActiveCall] = useState(null);
  const [incomingCall, setIncomingCall] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStreams, setRemoteStreams] = useState({});
  const [participants, setParticipants] = useState([]);
  const [screenSharing, setScreenSharing] = useState(false);

  useEffect(() => {
    if (!socket) {
      return undefined;
    }

    const handleParticipants = ({ roomId, participantIds }) => {
      setParticipants((prev) => (activeCall?.roomId === roomId || prev.length ? participantIds : prev));
    };

    const handleUserJoined = async ({ roomId, userId }) => {
      if (!activeCall || activeCall.roomId !== roomId || userId === currentUser?.id) {
        return;
      }

      await createPeer(userId, true, roomId);
    };

    const handleParticipantLeft = ({ roomId, userId }) => {
      if (activeCall?.roomId !== roomId) {
        return;
      }

      cleanupPeer(userId);
      setParticipants((prev) => prev.filter((participantId) => participantId !== userId));
      setRemoteStreams((prev) => {
        const next = { ...prev };
        delete next[userId];
        return next;
      });
    };

    const handleSignal = async ({ roomId, fromUserId, signal }) => {
      if (!activeCall || activeCall.roomId !== roomId || fromUserId === currentUser?.id) {
        return;
      }

      let peer = peerConnections.current.get(fromUserId);
      if (!peer) {
        peer = await createPeer(fromUserId, false, roomId);
      }

      if (signal.type === "offer") {
        await peer.setRemoteDescription(new RTCSessionDescription(signal));
        const answer = await peer.createAnswer();
        await peer.setLocalDescription(answer);
        socket.emit("call:signal", { roomId, toUserId: fromUserId, signal: answer });
      } else if (signal.type === "answer") {
        await peer.setRemoteDescription(new RTCSessionDescription(signal));
      } else if (signal.candidate) {
        await peer.addIceCandidate(new RTCIceCandidate(signal));
      }
    };

    const handleIncomingCall = (invite) => {
      setIncomingCall(invite);
    };

    const handleAccepted = async ({ roomId }) => {
      if (activeCall?.roomId === roomId) {
        socket.emit("call:join", { roomId }, ({ participantIds }) => {
          setParticipants(participantIds);
        });
      }
    };

    const handleDeclined = ({ roomId }) => {
      if (activeCall?.roomId === roomId) {
        leaveCall();
      }
      setIncomingCall(null);
    };

    socket.on("call:participants", handleParticipants);
    socket.on("call:user-joined", handleUserJoined);
    socket.on("call:participant-left", handleParticipantLeft);
    socket.on("call:signal", handleSignal);
    socket.on("call:incoming", handleIncomingCall);
    socket.on("call:accepted", handleAccepted);
    socket.on("call:declined", handleDeclined);

    return () => {
      socket.off("call:participants", handleParticipants);
      socket.off("call:user-joined", handleUserJoined);
      socket.off("call:participant-left", handleParticipantLeft);
      socket.off("call:signal", handleSignal);
      socket.off("call:incoming", handleIncomingCall);
      socket.off("call:accepted", handleAccepted);
      socket.off("call:declined", handleDeclined);
    };
  }, [socket, activeCall, currentUser]);

  async function createPeer(remoteUserId, initiator, roomId) {
    if (peerConnections.current.has(remoteUserId)) {
      return peerConnections.current.get(remoteUserId);
    }

    const peer = new RTCPeerConnection(rtcConfig);
    peerConnections.current.set(remoteUserId, peer);

    const stream =
      localStreamRef.current ||
      (await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: activeCall?.mode === "video"
      }));
    if (!localStreamRef.current) {
      localStreamRef.current = stream;
      setLocalStream(stream);
    }

    stream.getTracks().forEach((track) => {
      peer.addTrack(track, stream);
    });

    peer.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit("call:signal", {
          roomId,
          toUserId: remoteUserId,
          signal: event.candidate
        });
      }
    };

    peer.ontrack = (event) => {
      setRemoteStreams((prev) => ({
        ...prev,
        [remoteUserId]: event.streams[0]
      }));
    };

    peer.onconnectionstatechange = () => {
      if (["failed", "closed", "disconnected"].includes(peer.connectionState)) {
        cleanupPeer(remoteUserId);
      }
    };

    if (initiator) {
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      socket.emit("call:signal", {
        roomId,
        toUserId: remoteUserId,
        signal: offer
      });
    }

    return peer;
  }

  function cleanupPeer(remoteUserId) {
    const peer = peerConnections.current.get(remoteUserId);
    if (!peer) {
      return;
    }

    peer.close();
    peerConnections.current.delete(remoteUserId);
  }

  async function startCall(call) {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: call.mode === "video"
    });
    localStreamRef.current = stream;
    setLocalStream(stream);
    setRemoteStreams({});
    setParticipants([currentUser.id]);
    setActiveCall(call);
    setIncomingCall(null);

    socket.emit("call:initiate", {
      roomId: call.roomId,
      mode: call.mode,
      targetType: call.targetType,
      targetUserId: call.targetUserId,
      groupId: call.groupId,
      label: call.label
    });

    if (call.targetType === "group") {
      socket.emit("call:join", { roomId: call.roomId }, ({ participantIds }) => {
        setParticipants(participantIds);
      });
    }
  }

  async function acceptIncomingCall() {
    if (!incomingCall) {
      return;
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: incomingCall.mode === "video"
    });
    localStreamRef.current = stream;
    setLocalStream(stream);
    setRemoteStreams({});
    setParticipants([currentUser.id]);
    setActiveCall(incomingCall);
    socket.emit("call:accept", { roomId: incomingCall.roomId }, ({ ok }) => {
      if (ok) {
        socket.emit("call:join", { roomId: incomingCall.roomId }, ({ participantIds }) => {
          setParticipants(participantIds);
        });
      }
    });
    setIncomingCall(null);
  }

  function declineIncomingCall() {
    if (!incomingCall) {
      return;
    }

    socket.emit("call:decline", { roomId: incomingCall.roomId });
    setIncomingCall(null);
  }

  function replaceVideoTrack(newTrack) {
    peerConnections.current.forEach((peer) => {
      const sender = peer.getSenders().find((item) => item.track?.kind === "video");
      if (sender && newTrack) {
        sender.replaceTrack(newTrack);
      }
    });
  }

  async function toggleScreenShare() {
    if (!localStream || !activeCall || activeCall.mode !== "video") {
      return;
    }

    if (screenSharing) {
      const cameraStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: true
      });
      replaceVideoTrack(cameraStream.getVideoTracks()[0]);
      setLocalStream((current) => {
        current?.getTracks().forEach((track) => track.stop());
        localStreamRef.current = cameraStream;
        return cameraStream;
      });
      setScreenSharing(false);
      return;
    }

    const displayStream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: false
    });
    const displayTrack = displayStream.getVideoTracks()[0];
    replaceVideoTrack(displayTrack);

    displayTrack.onended = async () => {
      setScreenSharing(false);
      const cameraStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: true
      });
      replaceVideoTrack(cameraStream.getVideoTracks()[0]);
      setLocalStream((current) => {
        current?.getTracks().forEach((track) => track.stop());
        localStreamRef.current = cameraStream;
        return cameraStream;
      });
    };

    setLocalStream((current) => {
      const nextStream = new MediaStream([...current.getAudioTracks(), displayTrack]);
      localStreamRef.current = nextStream;
      return nextStream;
    });
    setScreenSharing(true);
  }

  function leaveCall() {
    if (activeCall) {
      socket.emit("call:leave", { roomId: activeCall.roomId });
    }

    peerConnections.current.forEach((peer) => peer.close());
    peerConnections.current.clear();
    localStream?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    setLocalStream(null);
    setRemoteStreams({});
    setParticipants([]);
    setActiveCall(null);
    setScreenSharing(false);
  }

  return {
    activeCall,
    incomingCall,
    localStream,
    remoteStreams,
    participants,
    screenSharing,
    startCall,
    acceptIncomingCall,
    declineIncomingCall,
    leaveCall,
    toggleScreenShare
  };
}
