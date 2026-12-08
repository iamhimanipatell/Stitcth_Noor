import React, { useState } from 'react'
import './CSS/LoginSignUp.css'
import { API_BASE_URL } from '../config'

const LoginSignUp = () => {

  const [state, setState] =  useState("Login");
  const [formData, setFormData] = useState({
    username:"",
    password:"",
    email:""
  })

  const changeHandler = (e) => {
    setFormData({...formData,[e.target.name]:e.target.value})
  }

  const login = async ()=>{
    console.log("Login Function Execcuted",formData);

    let responseData;
    await fetch(`${API_BASE_URL}/login`,{
      method:'POST',
      headers:{
        Accept:'application/form-data',
        'Content-Type':'application/json',
      },
      body: JSON.stringify(formData),
    }).then((response)=>response.json()).then((data)=>responseData=data)
    
    if(responseData.success){
      localStorage.setItem('auth-token',responseData.token);
      window.location.replace("/");
    }
    else{
      alert(responseData.errors);
    }
  }
  const signup = async ()=>{
    console.log("Signup Function Execcuted",formData);
     let responseData;
    await fetch(`${API_BASE_URL}/signup`,{
      method:'POST',
      headers:{
        Accept:'application/form-data',
        'Content-Type':'application/json',
      },
      body: JSON.stringify(formData),
    }).then((response)=>response.json()).then((data)=>responseData=data)
    
    if(responseData.success){
      localStorage.setItem('auth-token',responseData.token);
      window.location.replace("/");
    }
    else{
      alert(responseData.errors);
    } 
  }



  return (
    <div className='loginsignup'>
      <div className="loginsignup-container">
        <h1>{state}</h1>

        <div className="loginsignup-fields">
         {state==="Sign Up" ? <input name='username' value={formData.username} onChange={changeHandler} type='text' placeholder='Your Name'/>:<></>}
          <input name='email' value={formData.email} onChange={changeHandler} type='email' placeholder='Email Address'/>
          <input name='password'  value={formData.password} onChange={changeHandler} type='password' placeholder='password'/>
        </div>
        <button onClick={() => { state === "Login" ? login() : signup()}}>Continue</button>
        {state==="Sign Up" ? <p className='loginsignup-login'>Already have an account? <span onClick={()=>{setState("Login")}}> Login here</span></p> 
        : <p className='loginsignup-login'>Create an account? <span onClick={()=>{setState("Sign Up")}}>Click here</span></p> }
       
        
        <div className="loginsignup-agree">
          <input type="checkbox" name='' id=''></input>
          <p> By continuing, I agree to the terms of use and privacy policy.</p>
        </div>
        </div>   
    </div>
  )
}

export default LoginSignUp
