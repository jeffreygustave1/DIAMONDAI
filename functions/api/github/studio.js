import {prepareGithubProposal} from "./proposals.js";

export function onRequestPost(context){
  return prepareGithubProposal(context,true);
}
