import { GoogleGenAI, InteractionWebRTCTransport } from "@google/genai";

export class LiveVisionClient {
  constructor({ onMessage = () => {}, onStatus = () => {}, onError = () => {}, onToolCall = async () => ({ ok:false, error:"tool-unavailable" }) } = {}) {
    this.onMessage=onMessage;this.onStatus=onStatus;this.onError=onError;this.onToolCall=onToolCall;
    this.session=null;this.transport=null;this.mediaStream=null;this.videoTrack=null;this.closing=false;this.currentText="";
  }
  async connect({interactionId,authToken,canvas,audioElement,audioStream}) {
    if(!interactionId||!authToken||!canvas||typeof canvas.captureStream!=="function")throw new Error("Live vision setup is incomplete.");
    this.closing=false;
    // The canvas used to be captured at a fixed 1 frame per second, which is all the model ever saw. Now every frame we draw is pushed to
    // the model the moment it is drawn (pushFrame), so it sees the screen as fast as we capture it. Older browsers fall back to 8 frames per second.
    const stream=canvas.captureStream(0),track=stream.getVideoTracks()[0];
    if(track&&typeof track.requestFrame==="function"){this.mediaStream=stream;this.videoTrack=track;}else{this.mediaStream=canvas.captureStream(8);this.videoTrack=null;}
    if(audioStream&&typeof audioStream.getAudioTracks==="function")for(const track of audioStream.getAudioTracks())this.mediaStream.addTrack(track);
    const ai=new GoogleGenAI({apiKey:authToken,apiVersion:"v1beta"});
    this.transport=new InteractionWebRTCTransport({mediaStream:this.mediaStream,audioElement});
    this.silenceRemoteAudio();
    try{
      this.session=await ai.interactions.connect(interactionId,{transport:this.transport,api_version:"v1beta"},{timeout_ms:30000});
      this.silenceRemoteAudio();this.onStatus("connected");this.receiveTask=this.receiveLoop();return true;
    }catch(error){this.releaseMedia();this.onStatus("offline");throw error;}
  }
  // Supacactus never speaks: whatever audio the model streams back is switched off at the connection, so it is silent even before it reaches any speaker.
  // Only the incoming audio is touched; the microphone track that goes out is left alone.
  silenceRemoteAudio(){
    const pc=this.transport&&this.transport.peerConnection;if(!pc)return;
    const off=()=>{try{for(const receiver of pc.getReceivers())if(receiver.track&&receiver.track.kind==="audio")receiver.track.enabled=false;}catch{}};
    off();
    if(!this.silenced){this.silenced=true;try{pc.addEventListener("track",event=>{if(event.track&&event.track.kind==="audio")event.track.enabled=false;});}catch{}}
  }
  pushFrame(){const track=this.videoTrack;if(track&&typeof track.requestFrame==='function'){try{track.requestFrame();return true;}catch{}}return false;}
  async sendText(text){const value=String(text||"").trim();if(!value||!this.session||this.closing)return false;await this.session.send(value);return true;}
  setMicEnabled(enabled){
    if(this.mediaStream)for(const track of this.mediaStream.getAudioTracks())track.enabled=Boolean(enabled);
    if(!this.transport||typeof this.transport.setAudioEnabled!=="function")return Boolean(this.mediaStream);
    return this.transport.setAudioEnabled(Boolean(enabled));
  }
  async receiveLoop(){
    try{
      for await(const raw of this.session.receive()){
        if(this.closing)break;
        const event=raw&&typeof raw==="object"?raw:{},type=event.event_type;
        if(type==="output.transcript.start"&&(!event.source||event.source==="model"))this.currentText="";
        if((type==="output.transcript.delta"||type==="step.delta")&&(!event.source||event.source==="model")){
          const delta=typeof event.text==="string"?event.text:typeof event.delta==="string"?event.delta:event.delta&&typeof event.delta.text==="string"?event.delta.text:"";
          if(delta){this.currentText+=delta;this.onMessage(this.currentText);}
        }else if(type==="function_call"){void this.handleFunctionCall(event);}
        else if(type==="error"){const detail=event.error&&event.error.message?event.error.message:event.message;this.onError(typeof detail==="string"?detail:"The live model returned an error.");}
        else if(type==="interaction.requires_reconnection")this.onStatus("reconnecting");
        else if(type==="interaction.completed"||type==="interaction.cancelled"||type==="interaction.canceled"){this.onStatus("ended");break;}
      }
    }catch(error){if(!this.closing)this.onError(error instanceof Error?error.message:"Live vision disconnected.");}
  }
  async handleFunctionCall(event){
    const call=event.function_call&&typeof event.function_call==="object"?event.function_call:event;
    const callId=typeof call.call_id==="string"?call.call_id:"",name=typeof call.name==="string"?call.name:"";
    if(!callId||!name||!this.session||this.closing)return;
    let args=call.arguments!==undefined?call.arguments:call.args!==undefined?call.args:{};
    if(typeof args==="string"){try{args=JSON.parse(args);}catch{args={};}}
    if(!args||typeof args!=="object")args={};
    try{
      const result=await this.onToolCall(name,args);
      if(this.session&&!this.closing)await this.session.send({event_type:"function_result",call_id:callId,name,is_error:!result||result.ok===false,result:result||{ok:false}});
    }catch(error){
      if(this.session&&!this.closing)await this.session.send({event_type:"function_result",call_id:callId,name,is_error:true,result:{error:error instanceof Error?error.message:"Tool failed."}});
    }
  }
  async stop(){
    if(this.closing)return;this.closing=true;const session=this.session;this.session=null;
    try{if(session)await session.complete();}catch{}
    this.releaseMedia();this.onStatus("offline");
  }
  releaseMedia(){
    if(this.mediaStream){for(const track of this.mediaStream.getTracks())track.stop();this.mediaStream=null;}
    if(this.transport&&this.transport.peerConnection){try{this.transport.peerConnection.close();}catch{}}
    this.transport=null;
  }
}